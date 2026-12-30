/** نغمة قصيرة. notes: [بعد كم ثانية، التردد]. المتصفح ما يسمح بالصوت إلا بعد ضغطة على الصفحة. */
export function beep(ctx: AudioContext | null, notes: [number, number][] = [[0, 880], [0.18, 1175]]) {
  if (!ctx) return;
  for (const [at, hz] of notes) {
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + at;
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    tone.connect(gain).connect(ctx.destination);
    tone.start(t);
    tone.stop(t + 0.3);
  }
}
