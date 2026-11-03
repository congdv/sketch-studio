// Left rail tools. Shape is a flyout, not a tool. Lesson is the AI script and sketch panel.
export const Tool = { Select: 'select', Pen: 'pen', Library: 'library', Sound: 'sound', Export: 'export', Lesson: 'lesson' } as const;
export type Tool = typeof Tool[keyof typeof Tool];

// What the whole studio is doing right now.
export const Mode = { Edit: 'edit', Play: 'play', Component: 'component', Record: 'record' } as const;
export type Mode = typeof Mode[keyof typeof Mode];
