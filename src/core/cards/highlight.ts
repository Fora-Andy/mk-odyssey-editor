/**
 * 卡面文本高亮（作者设计里的「瘴气符文」）：在指定文本段落后画绿色虚线圆角框。
 *
 * 数据按「段内字符区间」存（`{ field, paragraph, start, end }`），渲染时跟着排版走：
 * 一段文字换行后，高亮会自动拆成每行一个矩形，不会像固定坐标那样错位。
 *
 * 样式取自作者 PSD 的矩形图层（`狂怒2.psd` 效果/绿/矩形 1，Photoshop 矩形工具）：
 * - 填充 #B3D7AD、描边 #2C6626、线宽 3px、虚线 [4,2]、图层不透明度 54%；
 * - 框高约字号的 1.15 倍（PSD 里 28px 字、38px 框），圆角约 5px。
 */

export interface TextHighlight {
  /** 文本字段：部队卡用 bodyText；行动卡后续用 basicText / powerText。 */
  field: 'bodyText' | 'basicText' | 'powerText';
  /** 段落序号（按空行拆段后的下标，从 0 开始）。 */
  paragraph: number;
  /** 段内字符区间 [start, end)。 */
  start: number;
  end: number;
}

export const HIGHLIGHT_STYLE = {
  fill: '#B3D7AD',
  stroke: '#2C6626',
  alpha: 0.54,
  lineWidth: 3,
  dash: [4, 2],
  radius: 5,
  /** 框比文字左右各宽出的像素 */
  padX: 3,
  /** 框高 / 字号 */
  heightRatio: 1.15,
} as const;

interface TextLine {
  /** 这一行的文字 */
  text: string;
  /** 这一行在段落文本里的起始下标（含） */
  start: number;
  /** 这一行在段落文本里的结束下标（不含） */
  end: number;
}

/**
 * 逐字断行（与 `drawLeftText` 的换行规则一致），返回带字符下标的行。
 * 调用前需已把 `ctx.font` 设为目标字体。
 */
export function layoutLines(text: string, maxWidth: number, measure: (text: string) => number): TextLine[] {
  const lines: TextLine[] = [];
  let line = '';
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '\n') {
      lines.push({ text: line, start, end: start + line.length });
      start = index + 1;
      line = '';
      continue;
    }
    const candidate = line + char;
    if (line && measure(candidate) > maxWidth) {
      lines.push({ text: line, start, end: start + line.length });
      start = index;
      line = char;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push({ text: line, start, end: start + line.length });
  return lines;
}

interface HighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 把「段内字符区间」换算成每行一个矩形。
 * 参数与渲染器保持一致：left/top 是段落在卡面上的左上角，lineHeight 是行高。
 */
export function highlightRects(
  paragraph: string,
  start: number,
  end: number,
  options: {
    left: number;
    top: number;
    maxWidth: number;
    lineHeight: number;
    fontSize: number;
    measure: (text: string) => number;
  },
): HighlightRect[] {
  const { left, top, maxWidth, lineHeight, fontSize, measure } = options;
  const boxHeight = Math.round(fontSize * HIGHLIGHT_STYLE.heightRatio);
  const lines = layoutLines(paragraph, maxWidth, measure);
  const rects: HighlightRect[] = [];
  lines.forEach((line, lineIndex) => {
    const segmentStart = Math.max(start, line.start);
    const segmentEnd = Math.min(end, line.end);
    if (segmentEnd <= segmentStart) return;
    const prefix = paragraph.slice(line.start, segmentStart);
    const part = paragraph.slice(segmentStart, segmentEnd);
    const x = left + measure(prefix) - HIGHLIGHT_STYLE.padX;
    const width = measure(part) + HIGHLIGHT_STYLE.padX * 2;
    const lineTop = top + lineIndex * lineHeight;
    rects.push({
      x,
      y: lineTop + (lineHeight - boxHeight) / 2,
      width,
      height: boxHeight,
    });
  });
  return rects;
}

/** 画一个作者样式的高亮框（填充 + 虚线描边，整体 54% 不透明）。 */
export function drawHighlightRect(ctx: CanvasRenderingContext2D, rect: HighlightRect): void {
  const radius = Math.min(HIGHLIGHT_STYLE.radius, rect.height / 2, rect.width / 2);
  ctx.save();
  ctx.globalAlpha = HIGHLIGHT_STYLE.alpha;
  ctx.beginPath();
  ctx.moveTo(rect.x + radius, rect.y);
  ctx.lineTo(rect.x + rect.width - radius, rect.y);
  ctx.quadraticCurveTo(rect.x + rect.width, rect.y, rect.x + rect.width, rect.y + radius);
  ctx.lineTo(rect.x + rect.width, rect.y + rect.height - radius);
  ctx.quadraticCurveTo(rect.x + rect.width, rect.y + rect.height, rect.x + rect.width - radius, rect.y + rect.height);
  ctx.lineTo(rect.x + radius, rect.y + rect.height);
  ctx.quadraticCurveTo(rect.x, rect.y + rect.height, rect.x, rect.y + rect.height - radius);
  ctx.lineTo(rect.x, rect.y + radius);
  ctx.quadraticCurveTo(rect.x, rect.y, rect.x + radius, rect.y);
  ctx.closePath();
  ctx.fillStyle = HIGHLIGHT_STYLE.fill;
  ctx.fill();
  ctx.strokeStyle = HIGHLIGHT_STYLE.stroke;
  ctx.lineWidth = HIGHLIGHT_STYLE.lineWidth;
  ctx.setLineDash([...HIGHLIGHT_STYLE.dash]);
  ctx.stroke();
  ctx.restore();
}

/** 从两个字符下标得到规范化的区间（含拖动方向）。 */
export function selectionRange(anchor: number, focus: number): { start: number; end: number } {
  return anchor <= focus ? { start: anchor, end: focus } : { start: focus, end: anchor };
}

/** 部队效果段落消失时：移除该段高亮，并让后续段落下标前移一格。 */
export function removeHighlightParagraph(
  highlights: readonly TextHighlight[] | undefined,
  field: TextHighlight['field'],
  paragraph: number,
): TextHighlight[] | undefined {
  if (!highlights || highlights.length === 0) return highlights as TextHighlight[] | undefined;
  let changed = false;
  const next: TextHighlight[] = [];
  for (const highlight of highlights) {
    if (highlight.field === field && highlight.paragraph === paragraph) {
      changed = true;
      continue;
    }
    if (highlight.field === field && highlight.paragraph > paragraph) {
      changed = true;
      next.push({ ...highlight, paragraph: highlight.paragraph - 1 });
    } else {
      next.push(highlight);
    }
  }
  if (!changed) return highlights as TextHighlight[];
  return next.length > 0 ? next : undefined;
}

/** 部队效果段落新增时：让指定段落下标及其后的高亮一起后移。 */
export function shiftHighlightParagraphs(
  highlights: readonly TextHighlight[] | undefined,
  field: TextHighlight['field'],
  fromParagraph: number,
  delta: number,
): TextHighlight[] | undefined {
  if (!highlights || highlights.length === 0 || delta === 0) {
    return highlights as TextHighlight[] | undefined;
  }
  let changed = false;
  const next: TextHighlight[] = [];
  for (const highlight of highlights) {
    if (highlight.field !== field || highlight.paragraph < fromParagraph) {
      next.push(highlight);
      continue;
    }
    const paragraph = highlight.paragraph + delta;
    if (paragraph < 0) {
      changed = true;
      continue;
    }
    if (paragraph !== highlight.paragraph) {
      changed = true;
      next.push({ ...highlight, paragraph });
    } else {
      next.push(highlight);
    }
  }
  if (!changed) return highlights as TextHighlight[];
  return next.length > 0 ? next : undefined;
}

/**
 * 文本被编辑（输入、删除、粘贴、插入行内图标）后，把瘴气符文区间映射到新文本。
 *
 * 之前只保存原字符下标，编辑文字后下标不变，框就会跑到别的字上（作者反馈：在后面加字，
 * 框选的文本会移动）。这里按「一次连续替换」处理 oldText -> newText：
 * - 高亮完全在编辑点之前：不动；
 * - 高亮完全在编辑点之后：整体平移；
 * - 高亮覆盖编辑点或在编辑区间内：起点留在替换起点，终点落在替换终点（新插入文字会并入框）；
 * - 区间被删空：移除该高亮。
 *
 * 同一字段/段落的其他高亮原样保留；字段/段落由调用方传入，避免编辑 basicText 时误改 powerText。
 */
export function adjustHighlightsForTextEdit(
  highlights: readonly TextHighlight[] | undefined,
  field: TextHighlight['field'],
  paragraph: number,
  oldText: string,
  newText: string,
): TextHighlight[] | undefined {
  if (!highlights || highlights.length === 0 || oldText === newText) {
    return highlights as TextHighlight[] | undefined;
  }

  let prefix = 0;
  const shortest = Math.min(oldText.length, newText.length);
  while (prefix < shortest && oldText[prefix] === newText[prefix]) prefix += 1;

  let suffix = 0;
  while (
    suffix < shortest - prefix &&
    oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const editStart = prefix;
  const editEnd = oldText.length - suffix;
  const insertedLength = newText.length - prefix - suffix;
  const delta = insertedLength - (editEnd - editStart);

  let changed = false;
  const next: TextHighlight[] = [];

  for (const highlight of highlights) {
    if (highlight.field !== field || highlight.paragraph !== paragraph) {
      next.push(highlight);
      continue;
    }

    let start = highlight.start;
    let end = highlight.end;

    if (end <= editStart) {
      // 高亮完全在编辑点之前；包括紧贴编辑点结束的情况。
    } else if (start >= editEnd) {
      // 高亮完全在编辑点之后；包括紧贴编辑点开始的情况（插在框前会把框整体后推）。
      start += delta;
      end += delta;
    } else {
      // 高亮跨过或在编辑区间内部：覆盖新插入的文字，删除部分则收缩。
      if (start < editStart) start = highlight.start;
      else start = editStart;
      if (end > editEnd) end = highlight.end + delta;
      else end = editStart + insertedLength;
    }

    if (end <= start) {
      changed = true;
      continue;
    }
    if (start !== highlight.start || end !== highlight.end) {
      changed = true;
      next.push({ ...highlight, start, end });
    } else {
      next.push(highlight);
    }
  }

  if (!changed) return highlights as TextHighlight[];
  return next.length > 0 ? next : undefined;
}

/**
 * 居中文本块的高亮矩形（行动 / 法术 / 神器用）。
 *
 * `lines` 必须是**渲染器实际使用的那一套断行**（`wrapLinesWithIndices`），
 * 这样高亮框才会贴着文字走，不会像固定坐标那样错位。
 */
export function highlightRectsCentered(
  lines: ReadonlyArray<{ text: string; start: number; end: number }>,
  start: number,
  end: number,
  options: {
    /** 文本块水平中心 */
    centerX: number;
    /** 文本块顶部（第一行行框的顶） */
    blockTop: number;
    lineHeight: number;
    fontSize: number;
    measure: (text: string) => number;
  },
): HighlightRect[] {
  const { centerX, blockTop, lineHeight, fontSize, measure } = options;
  const boxHeight = Math.round(fontSize * HIGHLIGHT_STYLE.heightRatio);
  const rects: HighlightRect[] = [];
  lines.forEach((line, lineIndex) => {
    const segmentStart = Math.max(start, line.start);
    const segmentEnd = Math.min(end, line.end);
    if (segmentEnd <= segmentStart) return;
    const lineWidth = measure(line.text);
    const lineLeft = centerX - lineWidth / 2;
    const prefix = line.text.slice(0, segmentStart - line.start);
    const part = line.text.slice(segmentStart - line.start, segmentEnd - line.start);
    rects.push({
      x: lineLeft + measure(prefix) - HIGHLIGHT_STYLE.padX,
      y: blockTop + lineIndex * lineHeight + (lineHeight - boxHeight) / 2,
      width: measure(part) + HIGHLIGHT_STYLE.padX * 2,
      height: boxHeight,
    });
  });
  return rects;
}

/**
 * 居中文本块的命中测试：把画布坐标换算成「段内第几个字符」。
 * 与 `highlightRectsCentered` 共用同一份 lines，保证选区和框一致。
 */
export function hitTestCentered(
  lines: ReadonlyArray<{ text: string; start: number; end: number }>,
  x: number,
  y: number,
  options: {
    centerX: number;
    blockTop: number;
    lineHeight: number;
    measure: (text: string) => number;
  },
): number | null {
  const { centerX, blockTop, lineHeight, measure } = options;
  const lineIndex = Math.floor((y - blockTop) / lineHeight);
  if (lineIndex < 0 || lineIndex >= lines.length) return null;
  const line = lines[lineIndex];
  const lineLeft = centerX - measure(line.text) / 2;
  let cursor = lineLeft;
  let index = line.start;
  for (const ch of line.text) {
    const width = measure(ch);
    if (x < cursor + width / 2) break;
    cursor += width;
    index += 1;
  }
  return index;
}
