import rough from "roughjs";
import type { RoughSVG } from "roughjs/bin/svg";
import { buildElement, svgEl } from "./build";
import { captionSvg } from "./caption";
import type { Project, Scene } from "./types";
import { animationTiming } from './timing';

const PAPER = "#f8f5ea";
const GRID_COLOR = "#ebe6d4";
const GRID_STEP = 40;

const FADE_MS = 400;
export const DEFAULT_HOLD_MS = 1800;


const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));


// Stroke-only paths are traced; fills and text fade in.
function animateIn(node: SVGElement, drawMs: number): Promise<unknown> {
  const anims: Animation[] = [];
  const paths = node.tagName === "path" ? [node as SVGPathElement] : [...node.querySelectorAll("path")];

  paths.forEach((p) => {
    const stroke = p.getAttribute("stroke");
    const fill = p.getAttribute("fill");
    const isFill = (fill && fill !== "none") || !stroke || stroke === "none";

    if (isFill) {
      anims.push(p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: Math.min(FADE_MS, drawMs * 0.5), delay: drawMs * 0.5, fill: "backwards" }));
      return;
    }

    const len = p.getTotalLength();
    p.style.strokeDasharray = String(len);
    const a = p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], {
      duration: drawMs,
      easing: "ease-out",
      fill: "backwards",
    });
    a.finished.then(() => { p.style.strokeDasharray = ""; }).catch(() => {});
    anims.push(a);
  });

  if (node.tagName === "text") {
    anims.push(node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: drawMs, fill: "backwards" }));
  }

  return Promise.all(anims.map((a) => a.finished.catch(() => {})));
}

// Framework-free renderer. Owns one <svg>.
export class Stage {
  private rc: RoughSVG;
  private project: Project | null = null;
  private runId = 0;
  private timelineFrame=false;
  private drawn: SVGElement = svgEl("g");
  private caption: SVGElement = svgEl("g");

  private svg: SVGSVGElement;

  constructor(svg: SVGSVGElement) {
    this.svg = svg;
    this.rc = rough.svg(svg);
  }

  setProject(project: Project): void {
    this.cancel();
    this.project = project;
    this.resetLayers();
    this.timelineFrame=false;
  }

  showFrame(svg:string):void{
    this.cancel();this.timelineFrame=true;
    const root=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
    this.svg.replaceChildren(...Array.from(root.children));
  }

  cancel(): void {
    this.runId++;
  }

  // Resolves when the scene is fully drawn, or when superseded.
  async show(index: number, animate: boolean): Promise<void> {
    const project = this.project;
    const scene = project?.scenes[index];
    if (!project || !scene) {
      return;
    }
    if(this.timelineFrame){this.resetLayers();this.timelineFrame=false;}

    const id = ++this.runId;
    this.drawn.replaceChildren();
    this.caption.replaceChildren();

    const chain = this.chainTo(project, index);
    this.drawStatic(chain.slice(0, -1));

    // CC replaces the caption in scenes that have lines; show the first one while editing.
    const useCc = project.cc !== false && (scene.subtitles?.length ?? 0) > 0;
    const cap = this.captionGroup(useCc ? scene.subtitles![0].text : scene.caption);
    this.caption.appendChild(cap);

    if (!animate) {
      this.drawStatic([scene]);
      return;
    }

    cap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, fill: "backwards" });
    const steps = scene.elements.reduce((count, e) => count + (e.type === 'group' ? e.elements.length : 1), 0);
    const timing = animationTiming(scene.duration, steps);

    for (const e of scene.elements) {
      if (id !== this.runId) {
        return;
      }
      if (e.hidden) { continue; }

      const node = buildElement(this.rc, e);
      if (!node) {
        continue;
      }

      this.drawn.appendChild(node);
      if (e.type === 'group') {
        const parts = [...node.children] as SVGElement[];
        parts.forEach((part) => { part.style.visibility = 'hidden'; });
        for (const part of parts) {
          if (id !== this.runId) { return; }
          part.style.visibility = 'visible';
          await animateIn(part, timing.draw);
          await wait(timing.pause);
        }
        continue;
      }
      await animateIn(node, timing.draw);
      await wait(timing.pause);
    }
  }

  private resetLayers(): void {
    const [w, h] = this.project!.size;
    this.svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    this.svg.replaceChildren();

    const back = svgEl("g");
    back.appendChild(svgEl("rect", { width: w, height: h, fill: PAPER }));

    const gridOpts = { stroke: GRID_COLOR, strokeWidth: 1, roughness: 0.4 };
    if (this.project!.paper !== 'plain') {
      for (let x = 0; x <= w; x += GRID_STEP) {
        back.appendChild(this.rc.line(x, 0, x, h, gridOpts));
      }
      for (let y = 0; y <= h; y += GRID_STEP) {
        back.appendChild(this.rc.line(0, y, w, y, gridOpts));
      }
    }

    this.drawn = svgEl("g");
    this.caption = svgEl("g");
    this.svg.append(back, this.drawn, this.caption);
  }

  // Scenes from the last non-inherit scene up to `index`.
  private chainTo(project: Project, index: number): Scene[] {
    const chain: Scene[] = [];
    for (let k = index; k >= 0; k--) {
      chain.unshift(project.scenes[k]);
      if (!project.scenes[k].inherit) {
        break;
      }
    }
    return chain;
  }

  private drawStatic(scenes: Scene[]): void {
    scenes.forEach((s) => {
      s.elements.forEach((e) => {
        if (e.hidden) { return; }
        const node = buildElement(this.rc, e);
        if (node) {
          this.drawn.appendChild(node);
        }
      });
    });
  }

  // Same caption drawing as the video frames, in the project's caption style.
  private captionGroup(str: string): SVGElement {
    const g = svgEl("g");
    if (!str) {
      return g;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">${captionSvg(str, this.project!.size, this.project!.captionStyle)}</svg>`;
    const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    g.append(...Array.from(root.children));
    return g;
  }
}
