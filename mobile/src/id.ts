// Local-only record ids (sessions, scheduled reps). Hermes/Expo Go has no global
// crypto.randomUUID, so we don't rely on it. ponytail: time+random is collision-safe
// enough for on-device local records; swap to a real UUID lib only if IDs ever sync cross-device.
export const createId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
