export type XY = { x: number; y: number };
export type Anchors = Record<string, [number, number]>;
export type Size = {
  id: string;
  width: number;
  height: number;
  boxWidth?: number;
  boxHeight?: number;
};
export type LayoutNode = XY &
  Size & {
    kind: string;
    parent?: string;
    children: LayoutNode[];
    depth: number;
    radius: number;
    route: number[];
    otherRoutes?: Map<string, number[]>;
  };
export type LayoutTree = {
  nodes: LayoutNode[];
  root: LayoutNode;
  order: LayoutNode[];
  verdict?: LayoutNode;
  byId: Map<string | undefined, LayoutNode>;
  groups: Map<string | undefined, LayoutNode[]>;
  threaded: boolean;
};
export type LayoutCards = Record<
  string,
  {
    tier?: number;
    detached?: boolean;
    otherParents?: string[];
    kind: string;
    parent?: string;
    thread?: string;
    inactive?: unknown;
  }
>;
export type Pins = Map<string, XY>;
