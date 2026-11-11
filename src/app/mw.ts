// Shared UI bindings. Section modules assign functions; boot assigns state and wires the DOM.
import type { Viewer } from '../viewer';
import type { Engine, PolyEngine } from '../engine';
import type { AppState } from './state';
import type { MwFns } from './mw-fns';
import type { DialogProvider, SampleInfo } from './types';

type Query = <T extends HTMLElement = HTMLElement>(sel: string) => T;

export interface MwBag extends MwFns {
  $: Query;
  state: AppState;
  viewer: Viewer;
  engine: Engine;
  polyEngine: PolyEngine;
  prefs: { tolTables: boolean };
  canvas: HTMLCanvasElement;
  ctxMenu: HTMLElement;
  TYPES: string[];
  FIT_TYPES: string[];
  samples: SampleInfo[] | null;
  UNITS: { id: string; label: string; f: number }[];
  peMask: Uint8Array | null;
  PANELS: readonly ['tree', 'dialog', 'table'];
  DIALOGS: DialogProvider[];
  AN_SOURCES: Record<string, () => Promise<any>>;
  brushUndo: number[][];
  regionOps: string[];
  curveDraft: { v: number; p: number[] }[];
  CURVE_OPT_DEF: [string, string, number, number, number, string][];
  [key: string]: any;
}

export const MW = {} as MwBag;
