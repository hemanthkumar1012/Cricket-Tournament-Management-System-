// Undo also advances the sequence. A lower score can still be the latest one.
export function acceptUpdate(previous, incoming) {
  if (!previous || previous.id !== incoming.id) return incoming;
  if (incoming.nextSequence < previous.nextSequence) return previous;
  return incoming;
}
