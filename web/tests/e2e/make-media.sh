#!/bin/bash
# Makes every test file into web/tests/media (git-ignored). Needs ffmpeg. Safe to run again: existing files are kept.
# Use FORCE=1 to rebuild.
set -u; here="$(cd "$(dirname "$0")" && pwd)"
cd "$(dirname "$0")/../media" 2>/dev/null || { mkdir -p "$(dirname "$0")/../media"; cd "$(dirname "$0")/../media"; }
X264="-c:v libx264 -preset veryfast -pix_fmt yuv420p"
mk() { # mk name ffmpeg-args...
  local out="$1"; shift
  [ -s "$out" ] && [ -z "${FORCE:-}" ] && return 0
  ffmpeg -v error -y "$@" "$out" || { echo "could not make $out"; rm -f "$out"; }
}

# Frame number in the top 40 rows: 10 blocks of 64 px, least significant first, bright = 1.
CODE="lum='if(lt(Y,40),if(mod(floor(N/pow(2,floor(X/64))),2),235,16),lum(X,Y)+40*sin((X+N*6)/30))':cb='cb(X,Y)':cr='cr(X,Y)'"
mk code.mp4 -f lavfi -i "color=c=0x305070:s=640x360:r=30:d=10,geq=$CODE" -f lavfi -i "sine=f=440:r=44100:d=10" $X264 -g 120 -bf 3 -c:a aac -b:a 128k
mk hd.mp4 -f lavfi -i "testsrc2=s=1920x1080:r=30:d=6" -f lavfi -i "sine=f=220:r=48000:d=6" $X264 -g 60 -c:a aac
mk rot0.mp4 -display_rotation 90 -f lavfi -i "testsrc2=s=640x360:r=30:d=3" $X264
mk rot.mp4 -display_rotation 90 -i rot0.mp4 -c copy

# A/V sync: a white flash and a 1 kHz beep start together at every whole second from 1 s, each 100 ms long.
mk sync.mp4 -f lavfi -i "color=c=black:s=640x360:r=30:d=8,geq=lum='if(gte(T,0.99)*lt(mod(T+0.001,1),0.1),235,16)':cb=128:cr=128" \
  -f lavfi -i "aevalsrc='if(gte(t,1)*lt(mod(t,1),0.1),0.6*sin(2*PI*1000*t),0)':s=48000:d=8" $X264 -g 30 -c:a aac -b:a 160k

# Loud and quiet halves, for silence removal and waveforms: 1 s tone, 1 s silence, and so on.
mk gaps.mp4 -f lavfi -i "testsrc2=s=640x360:r=30:d=8" -f lavfi -i "aevalsrc='if(lt(mod(t,2),1),0.5*sin(2*PI*300*t),0)':s=48000:d=8" $X264 -g 30 -c:a aac
# 120 beats a minute: a short click every half second.
mk beat.wav -f lavfi -i "aevalsrc='0.8*exp(-60*mod(t,0.5))*sin(2*PI*90*t)+0.3*exp(-90*mod(t,0.5))*(random(0)-0.5)':s=44100:d=20"
mk tone.mp3 -f lavfi -i "sine=f=330:r=44100:d=12" -c:a libmp3lame -b:a 128k
mk tone.m4a -f lavfi -i "sine=f=330:r=44100:d=12" -c:a aac
mk mute.mp4 -f lavfi -i "testsrc2=s=640x360:r=30:d=4" $X264 -an
# Speech sits in the centre channel of most 5.1 files: only the centre has sound here.
mk surround.mp4 -f lavfi -i "testsrc2=s=320x180:r=30:d=4" -f lavfi -i "aevalsrc=0|0|0.5*sin(2*PI*500*t)|0|0|0:c=5.1:s=48000:d=4" $X264 -c:a aac -b:a 320k

# Unusual rates and lengths
mk fps1.mp4 -f lavfi -i "testsrc2=s=640x360:r=1:d=8" $X264 -g 4
mk fps120.mp4 -f lavfi -i "testsrc2=s=640x360:r=120:d=4" -f lavfi -i "sine=f=440:d=4" $X264 -g 120 -c:a aac
mk vfr.mp4 -f lavfi -i "testsrc2=s=640x360:r=30:d=6,select='if(between(t,2,4),not(mod(n,3)),1)'" -fps_mode vfr $X264 -g 60
mk tiny.mp4 -f lavfi -i "testsrc2=s=320x180:r=30" -frames:v 2 $X264
mk one.mp4 -f lavfi -i "testsrc2=s=320x180:r=30" -frames:v 1 $X264
mk uhd.mp4 -f lavfi -i "testsrc2=s=3840x2160:r=30:d=3" -f lavfi -i "sine=f=440:d=3" $X264 -g 60 -b:v 30M -c:a aac
mk longgop.mp4 -f lavfi -i "testsrc2=s=1280x720:r=30:d=20" -f lavfi -i "sine=f=440:d=20" $X264 -g 600 -keyint_min 600 -sc_threshold 0 -c:a aac
# Five minutes of sound: long enough that decoding it takes a while
mk long.mp4 -f lavfi -i "testsrc2=s=320x180:r=10:d=300" -f lavfi -i "sine=f=440:r=48000:d=300" $X264 -g 20 -c:a aac -b:a 128k
mk odd.mp4 -f lavfi -i "testsrc2=s=642x358:r=30:d=2" $X264
mk offset.mp4 -itsoffset 0.5 -f lavfi -i "testsrc2=s=320x180:r=30:d=3" -f lavfi -i "sine=f=440:d=3.5" $X264 -c:a aac
# Codecs
mk vp9.webm -f lavfi -i "testsrc2=s=640x360:r=30:d=3" -f lavfi -i "sine=f=440:d=3" -c:v libvpx-vp9 -deadline realtime -cpu-used 8 -b:v 1M -c:a libopus
mk hevc.mp4 -f lavfi -i "testsrc2=s=640x360:r=30:d=2" -c:v libx265 -preset ultrafast -x265-params log-level=error -tag:v hvc1 -pix_fmt yuv420p
mk clip.mov -f lavfi -i "testsrc2=s=640x360:r=30:d=2" -f lavfi -i "sine=f=440:d=2" $X264 -c:a pcm_s16le
mk clip.mkv -f lavfi -i "testsrc2=s=640x360:r=30:d=2" $X264
# Green screen: green with a red box in the middle
mk green.mp4 -f lavfi -i "color=c=0x00ff00:s=640x360:r=30:d=3,drawbox=x=220:y=80:w=200:h=200:color=red:t=fill" $X264
# Pictures
mk pic.jpg -f lavfi -i "testsrc2=s=1600x1200" -frames:v 1
mk alpha.png -f lavfi -i "color=c=red@0.0:s=400x400,format=rgba,drawbox=x=100:y=100:w=200:h=200:color=blue@1:t=fill:replace=1" -frames:v 1
mk pic.webp -f lavfi -i "testsrc2=s=800x600" -frames:v 1 -c:v libwebp
mk anim.gif -f lavfi -i "testsrc2=s=200x200:r=10:d=2"
# See-through moving pictures: a red square that travels over nothing, 12 pictures of 0.1 s
mk moves.gif -f lavfi -i "color=black@0:s=160x90:r=10:d=1.2,format=rgba,geq=r=255:g=0:b=0:a='if(between(X,N*10,N*10+30)*between(Y,20,60),255,0)'" -vf "split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse"
mk moves.webp -f lavfi -i "color=black@0:s=160x90:r=10:d=1.2,format=rgba,geq=r=255:g=0:b=0:a='if(between(X,N*10,N*10+30)*between(Y,20,60),255,0)'" -c:v libwebp_anim -lossless 0 -q:v 90 -loop 0
mk big.jpg -f lavfi -i "testsrc2=s=6000x4000" -frames:v 1
# Talk for the stand-in speech models: whistles instead of a voice, 6 s and 2.5 minutes
for n in talk talks; do [ -s $n.mp4 ] || { node "$here/whistle.mjs" $n.wav $([ $n = talks ] && echo long); ffmpeg -v error -y -f lavfi -i "color=c=0x305070:s=360x640:r=30" -i $n.wav -shortest -c:v libx264 -pix_fmt yuv420p -g 30 -c:a aac -b:a 128k $n.mp4; rm $n.wav; }; done
# A computer voice, for real speech models. Only where ffmpeg has it.
ffmpeg -hide_banner -filters 2>/dev/null | grep -q flite && mk say.mp4 -f lavfi -i "color=c=0x305070:s=360x640:r=30" -f lavfi -i "flite=voice=slt:text='Today we are going to visit the palace in the middle of the city. After lunch we will walk to the market.'" -shortest -c:v libx264 -pix_fmt yuv420p -c:a aac
[ -s say.mp4 ] && mk noisy.mp4 -f lavfi -i "color=c=0x305070:s=360x640:r=30:d=13" -i say.mp4 -f lavfi -i "anoisesrc=c=pink:a=0.5:r=48000:d=3" -filter_complex "[1:a]atrim=0:5,asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=mono,asplit[a][c];[2:a]aformat=channel_layouts=mono[b];[a][b][c]concat=n=3:v=0:a=1[o]" -map 0:v -map "[o]" -shortest # speech, 3 s of hiss, speech
# Broken files
# Four different pictures of 2 s each, with hard cuts at 2, 4 and 6 s.
mk scenes.mp4 -f lavfi -i "mandelbrot=s=640x360:r=30:start_scale=2" -loop 1 -i pic.jpg -f lavfi -i "testsrc2=s=640x360:r=30" -loop 1 -i astro.png -filter_complex "[0]trim=0:2,setpts=PTS-STARTPTS,format=yuv420p[a];[1]zoompan=z='1+on/300':d=60:s=640x360:fps=30,trim=0:2,setpts=PTS-STARTPTS,format=yuv420p[b];[2]trim=0:2,setpts=PTS-STARTPTS,format=yuv420p[c];[3]crop=512:288,scale=640:360,fps=30,trim=0:2,setpts=PTS-STARTPTS,format=yuv420p[d];[a][b][c][d]concat=n=4:v=1[v]" -map "[v]" $X264 -g 60
[ -s cut.mp4 ] || head -c 90000 hd.mp4 > cut.mp4                                  # download stopped part way: no index
[ -s noise.mp4 ] || head -c 200000 /dev/urandom > noise.mp4                        # not a video at all
[ -s empty.mp4 ] || : > empty.mp4
[ -s bad.jpg ] || head -c 3000 /dev/urandom > bad.jpg
[ -s renamed.mp4 ] || echo "hello, this is a text file" > renamed.mp4
# Index is fine but a stretch of the picture data in the middle is overwritten.
[ -s damaged.mp4 ] || { ffmpeg -v error -y -i code.mp4 -c copy -movflags +faststart damaged.mp4; s=$(stat -c %s damaged.mp4); dd if=/dev/urandom of=damaged.mp4 bs=1 seek=$((s/2)) count=20000 conv=notrunc 2>/dev/null; }
# A picture filmed by a hand that shakes while it pans slowly to the right, and one under lamps that flicker. The moves are known: tests/e2e/scenarios/22-better.mjs.
SX="9*sin(2*PI*2.3*t)+6*sin(2*PI*4.1*t+1)+3*sin(2*PI*7.7*t+2)"; SY="8*sin(2*PI*1.9*t+.5)+5*sin(2*PI*5.3*t)"; SA="(0.7*sin(2*PI*1.7*t)+0.35*sin(2*PI*4.7*t+1))*PI/180"
if [ -e b_moto.mp4 ]; then
  mk scene.png -ss 1 -i b_moto.mp4 -frames:v 1
  mk shaky.mp4 -loop 1 -framerate 30 -t 6 -i scene.png -vf "scale=2160:3840:flags=lanczos,format=gbrp,crop=1440:2560:'2*(180+(t-3)*30-($SX))':'2*(320-($SY))':exact=1,rotate='$SA':ow=iw:oh=ih:c=gray,scale=720:1280:flags=area,format=yuv420p" -c:v libx264 -crf 14 -preset fast
  mk flicker.mp4 -loop 1 -framerate 30 -t 4 -i scene.png -vf "format=yuv444p,geq=lum='16+(lum(X,Y)-16)*(0.72+0.14*sin(2*PI*11.1*T)+0.06*sin(2*PI*6.3*T+1))':cb='128+(cb(X,Y)-128)*(0.72+0.14*sin(2*PI*11.1*T)+0.06*sin(2*PI*6.3*T+1))':cr='128+(cr(X,Y)-128)*(0.72+0.14*sin(2*PI*11.1*T)+0.06*sin(2*PI*6.3*T+1))',format=yuv420p" -c:v libx264 -crf 14 -preset fast
  mk dark.png -i scene.png -vf "eq=brightness=-0.18:contrast=.6" -frames:v 1
  mk noisy.png -i dark.png -vf "noise=alls=22:allf=t" -frames:v 1
fi
ls -la | awk '{print $5, $9}'
# A small finished reel with known edits, for the template tests: a shot, two panels that come in one after the other, a picture in the picture, a shot that fades out.
C="scale=540:960:force_original_aspect_ratio=increase,crop=540:960,setsar=1,fps=30"
mk reel.mp4 -loop 1 -t 6 -i astro.png -f lavfi -i "mandelbrot=s=540x960:r=30:start_scale=2.4:end_scale=1.2:end_pts=300,format=yuv420p" -f lavfi -i "mandelbrot=s=540x960:r=30:start_x=-0.75:start_y=0.1:start_scale=0.05:end_scale=0.01:end_pts=300,hue=h=120,format=yuv420p" -i beat.wav -filter_complex "[0]split=2[a1][a2];[1]split=2[m1][m2];[2]split=2[n1][n2];[m1]trim=0:1.2,setpts=PTS-STARTPTS,$C[s1];color=black:540x960:r=30:d=1.5[k];[a1]$C,crop=540:480:0:100[t];[n1]trim=0:2,setpts=PTS-STARTPTS,$C,crop=540:480:0:200[u];[k][t]overlay=0:0:shortest=1[k1];[k1][u]overlay=0:480:enable='gte(t,0.3)',trim=0:1.5,setpts=PTS-STARTPTS[s2];[m2]trim=2:3.8,setpts=PTS-STARTPTS,$C[g];[a2]scale=270:270,setsar=1,fps=30[i];[g][i]overlay=135:345:enable='between(t,0.4,1.39)',trim=0:1.8,setpts=PTS-STARTPTS[s3];[n2]trim=3:4.5,setpts=PTS-STARTPTS,$C,fade=out:st=0.8:d=0.6[s4];[s1][s2][s3][s4]concat=n=4:v=1:a=0[v]" -map "[v]" -map 3:a -t 6 -c:v libx264 -crf 24 -pix_fmt yuv420p -c:a aac
# A short podcast with known truth: three cameras, two microphones, a logo.
[ -s podcast/truth.json ] || node --experimental-strip-types "$here/make-podcast.mjs" podcast 77 2
# Real footage made 2.5 and 1.67 times smaller, in the middle of a picture as large as before: a close-up of it can be compared with the footage itself.
for f in track-face b_astro b_coffee b_grass b_gravel b_moto b_rocket b_cat figure; do [ -e $f.mp4 ] || continue; for s in 288x512 432x768; do mk near-$f-${s%x*}.mp4 -ss 1 -t 1 -i $f.mp4 -vf "scale=${s%x*}:${s#*x}:flags=lanczos,pad=720:1280:(ow-iw)/2:(oh-ih)/2:gray,setsar=1" -an -c:v libx264 -crf 14 -pix_fmt yuv420p; done; mk near-$f-full.mp4 -ss 1 -t 1 -i $f.mp4 -an -c:v libx264 -crf 10 -pix_fmt yuv420p; done
