Create an editable Sketch Studio Short about the topic below. Return one JSON object only. Use the same language as the topic. Explain one idea per scene through drawings. Write short spoken sentences and a concise caption. Make all drawings from editable shapes, with clear silhouettes and a consistent palette. Stagger their entrances to match the narration. Hold the completed drawing for a moment before the next scene.

Use this structure, replacing the example content:
{"name":"Sunrise","scenes":[{"title":"First light","caption":"The sun rises.","narration":"Watch the sun appear above the horizon.","duration":5,"elements":[{"shape":{"type":"line","x1":100,"y1":490,"x2":644,"y2":490,"stroke":"#234565"},"start":0,"duration":0.6,"entrance":"draw"},{"shape":{"type":"ellipse","cx":372,"cy":380,"w":200,"h":200,"fill":"#f9bb42"},"start":0.7,"duration":1.4,"entrance":"grow"}]}]}

Use 1–12 scenes of 3–60 seconds, at most 180 seconds total. Times are seconds relative to each scene. Start the first drawing at 0. The canvas is 744 by 860. Keep drawings inside x=40–704 and y=50–700. Leave the bottom clear for captions. Use these shape types and exact fields:
- rect with x, y, w, h
- ellipse with cx, cy, w, h
- line with x1, y1, x2, y2
- arrow with from and to as [x,y] pairs
- polygon or path with points as an array of [x,y] pairs
- text with x, y, text, size and color for short labels only

Use numeric coordinates. For outlines use stroke and width, for fills use fill, with hex colors. Choose draw, fade, grow, pop or slide for entrance. Each element must contain shape, start, duration and entrance. Do not include URLs, code or audio files.
