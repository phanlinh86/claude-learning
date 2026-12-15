#!/bin/sh
# Bon's flight cover sweep (report-only): the same seeds per variant → tests/sim/out/flight_cv_<name>.md
cd "$(dirname "$0")/../.."
A="--n 16 --ages 3,4,6 --models typical,high,slow3,lifter --jobs 2"
node tests/sim/flight_cover.js $A --tag cv_base
node tests/sim/flight_cover.js $A --tag cv_up09 --config '{"flyUp":0.9}'
node tests/sim/flight_cover.js $A --tag cv_up09b45 --config '{"flyUp":0.9,"flyBehind":0.45}'
node tests/sim/flight_cover.js $A --tag cv_small --config '{"flyHK":0.46,"flyHMax":120}'
SIM_PATCH=tests/sim/patches/flight_side.json node tests/sim/flight_cover.js $A --tag cv_side05 --config '{"flySide":0.5}'
SIM_PATCH=tests/sim/patches/flight_side.json node tests/sim/flight_cover.js $A --tag cv_side05up09 --config '{"flySide":0.5,"flyUp":0.9}'
SIM_PATCH=tests/sim/patches/flight_side.json node tests/sim/flight_cover.js $A --tag cv_side05up09small --config '{"flySide":0.5,"flyUp":0.9,"flyHK":0.46,"flyHMax":120}'
