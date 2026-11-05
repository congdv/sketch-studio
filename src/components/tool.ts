// Left rail tools. Shape is a flyout, not a tool. Lesson is the AI script and sketch panel.
// Voice opens the cloned-voice editor over the stage and timeline.
export const Tool = { Select: 'select', Pen: 'pen', Fill: 'fill', Library: 'library', Sound: 'sound', Export: 'export', Lesson: 'lesson', Voice: 'voice' } as const;
export type Tool = typeof Tool[keyof typeof Tool];

// What the whole studio is doing right now.
export const Mode = { Edit: 'edit', Play: 'play', Component: 'component', Record: 'record' } as const;
export type Mode = typeof Mode[keyof typeof Mode];
