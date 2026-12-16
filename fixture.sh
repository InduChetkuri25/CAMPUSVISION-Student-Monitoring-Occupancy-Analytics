set -eu
curl -fsSL https://raw.githubusercontent.com/scikit-image/scikit-image/v0.22.0/skimage/data/astronaut.png -o .test.png
ffmpeg -y -loglevel error -loop 1 -i .test.png -t 4 -r 5 -c:v libvpx -pix_fmt yuv420p .test.webm
