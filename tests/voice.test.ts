import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rhythm, addVoice, copyVoice, defaultVoice, guessRhythm, lineKey, linesToCues, parseVoice, parseVoiceLibrary, readingScript, samplePace, sceneWithVoice, voicePlan, RHYTHMS, splitSentences, staleLines, syncLines, voiceFor } from '../src/engine/voice.ts';
import type { VoiceLine } from '../src/engine/types.ts';

test('splitSentences keeps each sentence with its punctuation', () => {
  assert.deepEqual(splitSentences('So, how does this work? It all started in 1867.  And here is the part!'),
    ['So, how does this work?', 'It all started in 1867.', 'And here is the part!']);
  assert.deepEqual(splitSentences('No ending'), ['No ending']);
  assert.deepEqual(splitSentences('   '), []);
});

test('guessRhythm suggests a rhythm from the sentence', () => {
  assert.equal(guessRhythm('But why does Canada have ten provinces?'), Rhythm.Curious);
  assert.equal(guessRhythm("And here's the interesting part!"), Rhythm.Excited);
  assert.equal(guessRhythm('It all started back in 1867.'), Rhythm.Storytelling);
  assert.equal(guessRhythm('To understand this, we need to look at the map.'), Rhythm.Calm);
  assert.equal(guessRhythm('Provinces own their power.'), Rhythm.Conversational);
});

test('syncLines follows the script and keeps choices for unchanged sentences', () => {
  const kept: VoiceLine = { text: 'It all started in 1867.', rhythm: Rhythm.Calm, clip: { id: 'c1', duration: 2000 }, clipKey: 'k' };
  const lines = syncLines('Why ten? It all started in 1867.', [kept]);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].rhythm, Rhythm.Curious, 'new sentence gets a suggestion');
  assert.deepEqual(lines[1], kept, 'unchanged sentence keeps its rhythm and clip');
});

test('a clip is stale when its sentence, rhythm or voice setup changes', () => {
  const voice = defaultVoice();
  voice.rhythms.curious = { refId: 'r1', refText: 'Hi', speed: 1 };
  const line: VoiceLine = { text: 'Why?', rhythm: Rhythm.Curious };
  const fresh = { ...line, clip: { id: 'c', duration: 900 }, clipKey: lineKey(line, voice) };
  assert.deepEqual(staleLines([fresh, line], voice), [1]);
  assert.deepEqual(staleLines([{ ...fresh, text: 'Why not?' }], voice), [0]);
  assert.deepEqual(staleLines([fresh], { ...voice, rhythms: { ...voice.rhythms, curious: { refId: 'r1', refText: 'Hi', speed: 1.2 } } }), [0]);
});

test('linesToCues times CC lines from the real clip lengths', () => {
  const lines: VoiceLine[] = [
    { text: 'So, how does this work?', rhythm: Rhythm.Conversational, clip: { id: 'a', duration: 2000 } },
    { text: 'It all started in 1867.', rhythm: Rhythm.Storytelling, clip: { id: 'b', duration: 1500 } },
  ];
  const cues = linesToCues(lines, 500);
  assert.deepEqual(cues.map((c) => [c.start, c.end, c.text]), [[0, 2000, 'So, how does this work?'], [2500, 4000, 'It all started in 1867.']]);
});

test('parseVoice fills in defaults and rejects bad settings', () => {
  const v = parseVoice({ gap: 400, rhythms: { excited: { refId: 'x', refText: 'Wow', speed: 1.1 } } });
  assert.equal(v.gap, 400);
  assert.equal(v.rhythms.excited.speed, 1.1);
  assert.equal(v.rhythms.calm.refId, undefined);
  assert.equal(parseVoice(null).gap, defaultVoice().gap);
  assert.throws(() => parseVoice({ rhythms: { excited: { speed: 9 } } }), /speed/i);
});

test('parseVoiceLibrary turns an old single setup into the first voice', () => {
  const lib = parseVoiceLibrary({ gap: 400, rhythms: { calm: { refId: 'r', refText: 'Hi', speed: 0.9 } } });
  assert.equal(lib.profiles.length, 1);
  assert.equal(lib.profiles[0].name, 'My voice');
  assert.equal(lib.profiles[0].gap, 400);
  assert.equal(lib.profiles[0].rhythms.calm.refId, 'r');
  assert.equal(parseVoiceLibrary(null).profiles.length, 1, 'never empty');
});

test('parseVoiceLibrary keeps several named voices', () => {
  const lib = parseVoiceLibrary({ profiles: [{ id: 'a', name: 'Teaching', gap: 300, rhythms: {} }, { id: 'b', name: 'Kids', gap: 500, rhythms: {} }] });
  assert.deepEqual(lib.profiles.map((p) => p.name), ['Teaching', 'Kids']);
  assert.throws(() => parseVoiceLibrary({ profiles: [{ id: 'a', name: 'x', rhythms: { calm: { speed: 9 } } }] }), /speed/i);
});

test('voiceFor picks the project voice, or the first one', () => {
  const lib = parseVoiceLibrary({ profiles: [{ id: 'a', name: 'A', rhythms: {} }, { id: 'b', name: 'B', rhythms: {} }] });
  assert.equal(voiceFor(lib, 'b').name, 'B');
  assert.equal(voiceFor(lib, 'gone').name, 'A');
  assert.equal(voiceFor(lib, undefined).name, 'A');
});

test('addVoice and copyVoice make new voices with fresh ids', () => {
  const lib = parseVoiceLibrary(null);
  const added = addVoice(lib, 'Friend');
  assert.equal(added.profiles.length, 2);
  assert.equal(added.profiles[1].name, 'Friend');
  assert.equal(added.profiles[1].rhythms.calm.refId, undefined, 'starts empty');
  const copied = copyVoice(added, added.profiles[0].id);
  assert.equal(copied.profiles[2].name, 'My voice copy');
  assert.notEqual(copied.profiles[2].id, copied.profiles[0].id);
});

test('readingScript gives each rhythm a 5-12s sentence to record, and cycles', () => {
  for (const { id } of RHYTHMS) {
    const first = readingScript(id, 0);
    const words = first.split(/\s+/).length;
    assert.ok(words >= 12 && words <= 30, `${id} script has ${words} words`);
    assert.notEqual(readingScript(id, 1), first, 'another sentence is different');
    assert.equal(readingScript(id, 99), readingScript(id, 99 % 3));
  }
});

test('samplePace makes each rhythm sound different, within speech limits', () => {
  const paces = RHYTHMS.map(({ id }) => samplePace(id));
  for (const p of paces) {
    assert.ok(p.rate >= 0.5 && p.rate <= 2 && p.pitch >= 0 && p.pitch <= 2);
  }
  assert.ok(samplePace(Rhythm.Excited).rate > samplePace(Rhythm.Calm).rate, 'excited is faster than calm');
  assert.equal(new Set(paces.map((p) => `${p.rate}/${p.pitch}`)).size, paces.length, 'all different');
});

test('voicePlan lists sentences to make and rhythms with no reference clip', () => {
  const voice = defaultVoice();
  voice.rhythms.curious = { refId: 'r1', refText: 'Hi', speed: 1 };
  const done: VoiceLine = { text: 'Why?', rhythm: Rhythm.Curious };
  const lines: VoiceLine[] = [{ ...done, clip: { id: 'c', duration: 900 }, clipKey: lineKey(done, voice) },
    { text: 'Why not?', rhythm: Rhythm.Curious }, { text: 'Wow!', rhythm: Rhythm.Excited }];
  assert.deepEqual(voicePlan(lines, voice), { todo: [1, 2], missing: [Rhythm.Excited] });
});

test('sceneWithVoice sets narration, CC from clip lengths, and room for the voice', () => {
  const lines: VoiceLine[] = [{ text: 'One.', rhythm: Rhythm.Calm, clip: { id: 'a', duration: 3000 } },
    { text: 'Two.', rhythm: Rhythm.Calm, clip: { id: 'b', duration: 4000 } }];
  const scene = { caption: '', duration: 2000, elements: [] };
  const next = sceneWithVoice(scene, lines, { id: 'joined', duration: 7500, name: 'v', source: 'clone' as const, volume: 1 }, 500);
  assert.equal(next.audio?.id, 'joined');
  assert.deepEqual(next.subtitles?.map((c) => [c.start, c.end]), [[0, 3000], [3500, 7500]]);
  assert.ok((next.duration ?? 0) >= 7500, 'scene grows to fit the voice');
});
