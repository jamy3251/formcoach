const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// @tensorflow-models/pose-detection references @mediapipe/pose for the
// BlazePose model, but we only use MoveNet (web) / ML Kit (native).
// Provide an empty stub so the bundler does not fail.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  "@mediapipe/pose": require.resolve("./mediapipe-pose-stub.js"),
};

module.exports = config;
