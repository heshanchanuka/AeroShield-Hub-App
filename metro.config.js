// metro.config.js
// Polyfills needed by the 'mqtt' npm package when running inside React Native.
// The mqtt library internally uses Node.js built-ins (Buffer, events) which
// are not available in the React Native JS environment by default.

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.extraNodeModules = {
  // Buffer is used by mqtt to encode/decode binary MQTT packets
  buffer: require.resolve('buffer'),
  // events is the Node.js EventEmitter, used by mqtt's client internally
  events: require.resolve('events'),
};

module.exports = config;
