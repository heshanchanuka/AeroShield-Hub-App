// index.ts — App entry point
//
// The 'mqtt' npm package internally uses Node.js's Buffer API to encode and
// decode binary MQTT packets. React Native's JS environment does not include
// Buffer by default, so we polyfill it here — BEFORE any other import — to
// avoid "Buffer is not defined" errors at runtime.

import { Buffer } from 'buffer';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
if (typeof (global as any).Buffer === 'undefined') {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (global as any).Buffer = Buffer;
}

import 'expo-router/entry';