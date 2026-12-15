set -eu
bash fixture.sh
ffmpeg -y -loglevel error -i .test.webm -t 1 -pix_fmt yuv420p .test.y4m
ffmpeg -y -loglevel error -i .test.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart .test.mp4
echo "::notice::Video fixtures prepared"
node pages-test.mjs
