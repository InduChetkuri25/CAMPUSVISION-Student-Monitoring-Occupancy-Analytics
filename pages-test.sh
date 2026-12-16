set -eu
bash fixture.sh
# Synthetic group scene. Vary the number of visible copies every two seconds.
ffmpeg -y -loglevel error -loop 1 -i .test.png -vf 'scale=240:240,tile=4x1' -frames:v 1 .test-group.png
ffmpeg -y -loglevel error -framerate 8 -loop 1 -i .test-group.png -t 8 -vf "drawbox=x=240:y=0:w=720:h=240:t=fill:enable='lt(t,2)',drawbox=x=480:y=0:w=480:h=240:t=fill:enable='lt(t,4)',drawbox=x=720:y=0:w=240:h=240:t=fill:enable='lt(t,6)'" -pix_fmt yuv420p .test.y4m
ffmpeg -y -loglevel error -i .test.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart .test.mp4
echo "::notice::Video fixtures prepared"
node pages-test.mjs
