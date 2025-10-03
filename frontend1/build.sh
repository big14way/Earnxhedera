#!/bin/bash

# First, install dependencies with force flag
yarn install --ignore-engines

# If install was successful, run the build
if [ $? -eq 0 ]; then
    yarn build
else
    echo "Failed to install dependencies"
    exit 1
fi