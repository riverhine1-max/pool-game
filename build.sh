#!/bin/sh
set -eu
npm run build
cp dist/exploding-pool.html dist/index.html
