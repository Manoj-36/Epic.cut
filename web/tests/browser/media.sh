#!/bin/bash
# Makes the odd files the format test reads. Each has the frame number as ten light or dark blocks across the top.
cd "$(dirname "$0")/../media" || exit 1
V="color=c=0x305070:s=640x360:r=30:d=6,geq=lum='if(lt(Y,40),if(mod(floor(N/pow(2,floor(X/64))),2),235,16),lum(X,Y)+40*sin((X+N*6)/30))':cb='cb(X,Y)':cr='cr(X,Y)'"
S="aevalsrc='0.5*sin(2*PI*(200+100*t)*t)':s=44100:d=6"   # a rising tone: its pitch says where in the file you are
f() { ffmpeg -v error -y "$@"; }
[ -f f-base.mkv ] || f -f lavfi -i "$V" -f lavfi -i "$S" -c:v ffv1 -c:a pcm_s16le f-base.mkv
B="-i f-base.mkv"; X="-c:v libx264 -pix_fmt yuv420p"
f $B -vf "select='not(eq(mod(n,7),3))*not(between(n,60,75))'" -fps_mode vfr $X -g 60 -bf 2 -c:a aac f-vfr.mp4
f -itsoffset 40 $B -map 0 $X -g 30 -c:a aac -copyts -avoid_negative_ts disabled f-late.mkv
f $B -itsoffset 1 $B -map 0:v -map 1:a -t 6 $X -g 30 -c:a aac f-audiolate.mp4
f -ss 2.5 -i code.mp4 -t 5 -c copy f-edit.mp4                 # starts between keyframes, relies on an edit list
f $B -vf "scale=639:359:flags=neighbor,pad=641:361" -c:v libx264 -pix_fmt yuv444p -c:a aac f-odd444.mp4
f $B $X -g 300 -bf 8 -b_strategy 2 -refs 6 -c:a aac f-deepb.mp4
f $B -c:v libvpx-vp9 -pix_fmt yuv420p10le -profile:v 2 -b:v 1M -cpu-used 8 -deadline realtime -c:a libopus f-vp9-10.webm
f $B -vf "setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc" -c:v libaom-av1 -pix_fmt yuv420p10le -cpu-used 8 -crf 40 -row-mt 1 -c:a libopus f-av1-hdr.mp4
f $B -an $X -g 30 f-silent.mp4
f $B $X -g 30 -ac 1 -ar 22050 -c:a aac f-mono.mp4
f $B $X -g 30 -af "pan=5.1|c0=0*c0|c1=0*c0|c2=c0|c3=0*c0|c4=0*c0|c5=0*c0" -c:a aac f-51.mp4   # sound only in the centre
f $B -c:v mpeg4 -c:a libmp3lame f-mpeg4.mp4                   # no browser plays this
f $B -vn -c:a libmp3lame f-tone.mp3; f $B -vn f-tone.wav; f $B -vn -c:a flac f-tone.flac; f $B -vn -c:a aac f-tone.m4a
f -f lavfi -i "${V/r=30:d=6/r=60:d=4}" $X -g 60 f-60.mp4
f $B -c:v libx265 -tag:v hvc1 -pix_fmt yuv420p -x265-params log-level=error -c:a aac f-hevc.mov
head -c 200000 code.mp4 > f-cut.mp4; echo "not a video" > f-text.mp4
ls -la f-*
[ -f f-heavy.mp4 ] || f -i f-base.mkv -vf "scale=1920:1080:flags=neighbor" $X -g 180 -bf 2 -c:a aac f-heavy.mp4   # 1080p, a single keyframe
