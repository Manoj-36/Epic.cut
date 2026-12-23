"""Segment Anything 2.1 or EdgeTAM taken apart into the four pieces the browser runs, at any picture size.

image(pixels)                                  -> feats0, feats1, feats2      once per picture
point(feats0, feats1, feats2, points, labels, prior, use_prior, multi) -> mask, iou, score, pointer   once per tap or picture
remember(feats2, mask, score, from_click)      -> tokens, tokens_pos          once per picture
attend(feats2, memory, memory_pos, memory_index) -> feats2 that knows the earlier pictures
"""
import torch, torch.nn as nn, torch.nn.functional as F
from transformers import AutoConfig, EdgeTamVideoModel, Sam2VideoModel

IDS = {'edge': 'yonigozlan/EdgeTAM-hf', 'tiny': 'facebook/sam2.1-hiera-tiny', 'small': 'facebook/sam2.1-hiera-small', 'large': 'facebook/sam2.1-hiera-large', 'base': 'facebook/sam2.1-hiera-base-plus'}


def load(name, size):
    from huggingface_hub import snapshot_download
    path = snapshot_download(IDS[name], allow_patterns=['*.json', '*.safetensors'])
    if name == 'edge':
        from transformers import EdgeTamVideoConfig as C
    else:
        from transformers import Sam2VideoConfig as C
    c = C.from_pretrained(path)
    g = size // 16
    c.image_size = size
    c.prompt_encoder_config.image_size = size
    c.vision_config.backbone_feature_sizes = [[g * 4] * 2, [g * 2] * 2, [g] * 2]
    c.memory_attention_rope_feat_sizes = [g, g]
    m = (EdgeTamVideoModel if name == 'edge' else Sam2VideoModel).from_pretrained(path, config=c, attn_implementation='sdpa').eval()
    return m


class Image(nn.Module):
    def __init__(s, m): super().__init__(); s.m = m
    def forward(s, pixels):
        f = s.m.vision_encoder(pixels).fpn_hidden_states
        d = s.m.mask_decoder
        return d.conv_s0(f[0]), d.conv_s1(f[1]), f[2]


class Point(nn.Module):
    def __init__(s, m):
        super().__init__(); s.m = m
        p = m.prompt_encoder; s.size = p.input_image_size
        # one row per label: -1 no mark, 0 remove, 1 keep, 2 and 3 corners of a frame
        s.register_buffer('rows', torch.cat([p.not_a_point_embed.weight, p.point_embed.weight]).detach(), persistent=False)
        s.register_buffer('waves', p.shared_embedding.positional_embedding.detach(), persistent=False)
        s.register_buffer('pe', m.get_image_wide_positional_embeddings().detach(), persistent=False)
    def forward(s, feats0, feats1, feats2, points, labels, prior, use_prior, multi):
        m, p, d = s.m, s.m.prompt_encoder, s.m.mask_decoder
        xy = (2 * (points + 0.5) / s.size - 1) @ (2 * torch.pi * s.waves)
        real = (labels >= 0).float()[..., None]
        sparse = torch.cat([xy.sin(), xy.cos()], -1) * real + s.rows[labels.long() + 1]
        sparse = torch.cat([sparse, s.rows[None, None, :1]], 2)
        dense = p.mask_embed(prior.clamp(-32, 32)) * use_prior + p.no_mask_embed.weight.reshape(1, -1, 1, 1) * (1 - use_prior)
        d.dynamic_multimask_via_stability = False
        # all four guesses, then pick: the single one if it is steady and several marks were given, else the best of the other three
        tokens = torch.cat([d.obj_score_token.weight, d.iou_token.weight, d.mask_tokens.weight])[None, None]
        tokens = torch.cat((tokens, sparse), 2)
        q, im = d.transformer(point_embeddings=tokens, image_embeddings=feats2 + dense, image_positional_embeddings=s.pe, attention_similarity=None)
        b, c, h, w = feats2.shape
        im = im.transpose(2, 3).view(b, c, h, w)
        up = d.activation(d.upscale_layer_norm(d.upscale_conv1(im) + feats1))
        up = d.activation(d.upscale_conv2(up) + feats0)
        out = q[:, :, 2:6]
        hyper = torch.cat([d.output_hypernetworks_mlps[i](out[:, :, i]) for i in range(4)], 1)
        masks = (hyper @ up.flatten(2)).view(1, 4, h * 4, w * 4)
        iou = d.iou_prediction_head(q[:, :, 1])[:, 0]
        score = d.pred_obj_score_head(q[:, :, 0])[:, 0]
        one = masks[:, 0]
        steady = (one > 0.05).float().sum((-1, -2)) >= 0.98 * (one > -0.05).float().sum((-1, -2)).clamp(min=1)
        single = steady & (multi < 0.5)
        best = iou[:, 1:].argmax(-1) + 1
        i = torch.where(single, torch.zeros_like(best), best)
        mask = masks[:, i.reshape(1)[0:1]]
        there = (score > 0).float()
        mask = mask * there[..., None, None] - 1024. * (1 - there[..., None, None])
        # as in Meta's code: the pointer comes from the single guess unless three were asked for
        ptr = m.object_pointer_proj(out[0, 0][torch.where(multi < 0.5, torch.zeros_like(best), best).reshape(1)])
        ptr = there * ptr + (1 - there) * m.no_object_pointer
        return mask, iou[0][i.reshape(1)], score.reshape(1), ptr


class Remember(nn.Module):
    def __init__(s, m, size): super().__init__(); s.m = m; s.size = size
    def forward(s, feats2, mask, score, from_click):
        m = s.m
        x = F.interpolate(mask, size=(s.size, s.size), mode='bilinear', align_corners=False)
        x = (x > 0).float() * from_click + torch.sigmoid(x) * (1 - from_click)
        x = x * m.config.sigmoid_scale_for_mem_enc + m.config.sigmoid_bias_for_mem_enc
        t, p = m.memory_encoder(feats2, x)
        if m.occlusion_spatial_embedding_parameter is not None:
            t = t + (1 - (score > 0).float()) * m.occlusion_spatial_embedding_parameter[..., None, None]
        if hasattr(m, 'spatial_perceiver'):
            t, p = m.spatial_perceiver(t, p)
            return t[0], p[0]
        return t.flatten(2)[0].T, p.flatten(2)[0].T


def turn(x, cos, sin):
    a, b = x.reshape(*x.shape[:-1], -1, 2).unbind(-1)
    return x * cos + torch.stack((-b, a), -1).flatten(-2) * sin


class Attend(nn.Module):
    """One head, so plain matrix products. `memory_index` names the place of each memory token; the last row means "no place"."""
    def __init__(s, m, size):
        super().__init__(); s.m = m; a = m.memory_attention; g = size // 16
        cos, sin = a.rotary_emb(torch.zeros(1), a.position_ids)
        s.register_buffer('qc', cos.reshape(1, g * g, -1), persistent=False); s.register_buffer('qs', sin.reshape(1, g * g, -1), persistent=False)
        ids = getattr(a, 'position_ids_k', a.position_ids)
        cos, sin = a.rotary_emb(torch.zeros(1), ids)
        cos, sin = cos.reshape(ids.shape[0], -1), sin.reshape(ids.shape[0], -1)
        s.none = ids.shape[0]
        s.register_buffer('kc', torch.cat([cos, torch.ones_like(cos[:1])]), persistent=False); s.register_buffer('ks', torch.cat([sin, torch.zeros_like(sin[:1])]), persistent=False)
        pos = m.vision_encoder.neck.position_encoding((1, m.hidden_dim, g, g), 'cpu', torch.float32) if hasattr(m.vision_encoder, 'neck') else None
        s.register_buffer('pos', pos.flatten(2).transpose(1, 2), persistent=False)
    def forward(s, feats2, memory, memory_pos, memory_index):
        b, c, h, w = feats2.shape
        x = feats2.flatten(2).transpose(1, 2) + 0.1 * s.pos
        kc, ks = s.kc[memory_index][None], s.ks[memory_index][None]
        for l in s.m.memory_attention.layers:
            y = l.layer_norm1(x); a = l.self_attn
            q, k = turn(a.q_proj(y), s.qc, s.qs), turn(a.k_proj(y), s.qc, s.qs)
            x = x + a.o_proj(F.scaled_dot_product_attention(q, k, a.v_proj(y)))
            y = l.layer_norm2(x); a = l.cross_attn_image
            q, k = turn(a.q_proj(y), s.qc, s.qs), turn(a.k_proj(memory + memory_pos), kc, ks)
            x = x + a.o_proj(F.scaled_dot_product_attention(q, k, a.v_proj(memory)))
            y = l.layer_norm3(x)
            x = x + (l.mlp(y) if hasattr(l, 'mlp') else l.linear2(l.activation(l.linear1(y))))
        return s.m.memory_attention.layer_norm(x).transpose(1, 2).view(b, c, h, w)


def constants(m, size):
    """What the per-picture loop needs besides the models."""
    from transformers.models.sam2_video.modeling_sam2_video import get_1d_sine_pe
    ptr = torch.zeros(16, 64)
    if m.config.enable_temporal_pos_encoding_for_object_pointers:
        ptr = m.temporal_positional_encoding_projection_layer(get_1d_sine_pe(torch.arange(16) / 15., m.hidden_dim))
    g = size // 16; edge = hasattr(m, 'spatial_perceiver')
    places = [256] * 256 + list(range(256)) if edge else list(range(g * g))
    return dict(size=size, noMem=m.no_memory_embedding.flatten().tolist(), tpos=m.memory_temporal_positional_encoding.reshape(7, 64).tolist(), ptrpos=ptr.tolist(), places=places, none=256 if edge else g * g)
