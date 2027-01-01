/**
 * Editable Word document.
 *
 * The document uses real Word styles, lists, tab stops and links. Columns, bands and side headings
 * are flattened into one column in reading order; photographs are left out.
 */
import { strToU8, zipSync } from 'fflate';
import { paperSize, type Design } from '../model/design';
import type { Run } from '../model/rich';
import type { ResumeDoc } from '../model/types';
import { buildView, type ViewLine } from '../model/view';

const TWIPS_PER_MM = 1440 / 25.4;
const TWIPS_PER_PT = 20;
const HALF_POINTS = 2;

// Characters XML 1.0 forbids would make Word reject the file.
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;

const esc = (s: string) =>
  s.replace(INVALID_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const twips = (pt: number) => Math.round(pt * TWIPS_PER_PT);
const hex = (c: string) => c.slice(1).toUpperCase();

interface RunStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
}

class Writer {
  private links = new Map<string, string>();

  run(text: string, s: RunStyle = {}): string {
    const props = [
      s.bold && '<w:b/>',
      s.italic && '<w:i/>',
      s.color && `<w:color w:val="${hex(s.color)}"/>`,
      s.underline && '<w:u w:val="single"/>',
    ]
      .filter(Boolean)
      .join('');
    const body = text
      .split('\t')
      .map((t) => (t ? `<w:t xml:space="preserve">${esc(t)}</w:t>` : ''))
      .join('<w:tab/>');
    return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${body}</w:r>`;
  }

  link(href: string, inner: string): string {
    if (!this.links.has(href)) this.links.set(href, `rLink${this.links.size + 1}`);
    return `<w:hyperlink r:id="${this.links.get(href)!}" w:history="1">${inner}</w:hyperlink>`;
  }

  runs(items: Run[]): string {
    return items
      .map((r) => {
        const inner = this.run(r.text, { ...r, underline: r.underline || !!r.href });
        return r.href ? this.link(r.href, inner) : inner;
      })
      .join('');
  }

  relationships(): string {
    const fixed = ['styles', 'numbering', 'settings']
      .map((n, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${n}" Target="${n}.xml"/>`)
      .join('');
    const links = [...this.links]
      .map(
        ([href, id]) =>
          `<Relationship Id="${id}" Type="${REL}/hyperlink" Target="${esc(href)}" TargetMode="External"/>`,
      )
      .join('');
    return `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${fixed}${links}</Relationships>`;
  }
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const W = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${REL}"`;

const paragraph = (style: string, content: string, props = '') =>
  `<w:p><w:pPr><w:pStyle w:val="${style}"/>${props}</w:pPr>${content}</w:p>`;

const JUSTIFY = { start: 'left', center: 'center', end: 'right' };

function styles(d: Design): string {
  const heading = d.fontHeading || d.fontBody;
  const fonts = (f: string) => `<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}" w:eastAsia="${f}"/>`;
  const size = (pt: number) =>
    `<w:sz w:val="${Math.round(pt * HALF_POINTS)}"/><w:szCs w:val="${Math.round(pt * HALF_POINTS)}"/>`;
  const style = (id: string, name: string, p: string, r: string, based = 'Normal') =>
    `<w:style w:type="paragraph" w:styleId="${id}"${id === 'Normal' ? ' w:default="1"' : ''}><w:name w:val="${name}"/>${
      id === 'Normal' ? '' : `<w:basedOn w:val="${based}"/>`
    }<w:qFormat/><w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
  const headingColor = { accent: d.accent, text: d.textColor, muted: d.mutedColor }[d.headingColor];
  const rule =
    d.divider === 'below' || d.divider === 'above'
      ? `<w:pBdr><w:${d.divider === 'below' ? 'bottom' : 'top'} w:val="single" w:sz="${Math.max(2, Math.round(d.dividerWidth * 8))}" w:space="1" w:color="${
          d.dividerColor === 'light' ? 'C8CCC9' : hex(d.dividerColor === 'accent' ? d.accent : d.textColor)
        }"/></w:pBdr>`
      : '';
  const nameColor = d.nameColor === 'accent' ? d.accent : d.textColor;
  const line = `w:line="${Math.round(d.lineHeight * 0.85 * 240)}" w:lineRule="auto"`;
  return `${XML}<w:styles ${W}>${[
    style(
      'Normal',
      'Normal',
      `<w:spacing w:before="0" w:after="0" ${line}/>`,
      `${fonts(d.fontBody)}<w:color w:val="${hex(d.textColor)}"/>${size(d.fontSize)}`,
    ),
    style(
      'Title',
      'Title',
      `<w:jc w:val="${JUSTIFY[d.headerAlign]}"/>`,
      `${fonts(d.nameFont || heading)}<w:b/>${d.nameCase === 'uppercase' ? '<w:caps/>' : ''}<w:color w:val="${hex(nameColor)}"/>${size(d.nameSize)}`,
    ),
    style(
      'Subtitle',
      'Subtitle',
      `<w:jc w:val="${JUSTIFY[d.headerAlign]}"/>`,
      `<w:color w:val="${hex(d.mutedColor)}"/>${size(d.headlineSize)}`,
    ),
    style(
      'Contact',
      'Contact',
      `<w:spacing w:before="40" w:after="0" ${line}/><w:jc w:val="${JUSTIFY[d.headerAlign]}"/>`,
      `<w:color w:val="${hex(d.mutedColor)}"/>`,
    ),
    style(
      'Heading1',
      'heading 1',
      `<w:keepNext/>${rule}<w:spacing w:before="${twips(d.sectionGap)}" w:after="${twips(Math.max(2, d.sectionGap * 0.3))}"/><w:jc w:val="${JUSTIFY[d.headingAlign]}"/><w:outlineLvl w:val="0"/>`,
      `${fonts(d.headingFont || heading)}${d.headingWeight === '400' ? '' : '<w:b/>'}${d.headingCase === 'uppercase' ? '<w:caps/>' : ''}<w:color w:val="${hex(headingColor)}"/>${size(d.headingSize)}`,
    ),
    style(
      'Heading2',
      'heading 2',
      `<w:keepNext/><w:spacing w:before="${twips(d.entryGap)}" w:after="0"/><w:outlineLvl w:val="1"/>`,
      `${d.titleWeight === '400' ? '' : '<w:b/>'}`,
    ),
    style('EntryDetail', 'Entry Detail', '<w:keepNext/>', `<w:color w:val="${hex(d.mutedColor)}"/>`),
    style(
      'ListBullet',
      'List Bullet',
      `<w:numPr><w:numId w:val="1"/></w:numPr><w:spacing w:before="${twips(d.bulletGap)}" w:after="0" ${line}/>`,
      '',
    ),
    style('ListNumber', 'List Number', `<w:spacing w:before="${twips(d.bulletGap)}" w:after="0" ${line}/>`, ''),
  ].join('')}</w:styles>`;
}

/** Numbering id 1 is the bullet list; each numbered list gets its own id so it restarts at 1. */
function numbering(d: Design, numberedLists: number): string {
  const indent = `<w:pPr><w:ind w:left="${twips(d.bulletIndent + 2)}" w:hanging="${twips(d.bulletIndent + 2)}"/></w:pPr>`;
  const symbol = { disc: '•', dash: '–', square: '▪', none: '' }[d.bullet];
  const level = (format: string, text: string) =>
    `<w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/>${indent}</w:lvl>`;
  const numbered = Array.from(
    { length: numberedLists },
    (_, i) =>
      `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`,
  ).join('');
  return `${XML}<w:numbering ${W}><w:abstractNum w:abstractNumId="1">${level('bullet', symbol)}</w:abstractNum><w:abstractNum w:abstractNumId="2">${level('decimal', '%1.')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>${numbered}</w:numbering>`;
}

export function toDocx(doc: ResumeDoc): Blob {
  const view = buildView(doc);
  const d = view.design;
  const w = new Writer();
  const body: string[] = [];
  let numberedLists = 0;

  const lines = (items: ViewLine[], bullets = false) => {
    items.forEach((l, i) => {
      const content = w.runs(l.runs) + (l.level ? w.run(` (${l.level})`) : '');
      if (l.kind === 'ol') {
        if (items[i - 1]?.kind !== 'ol') numberedLists++;
        body.push(
          paragraph(
            'ListNumber',
            content,
            `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numberedLists + 1}"/></w:numPr>`,
          ),
        );
      } else body.push(paragraph(l.kind === 'ul' || bullets ? 'ListBullet' : 'Normal', content));
    });
  };

  if (view.name) body.push(paragraph('Title', w.run(view.name)));
  if (view.headline) body.push(paragraph('Subtitle', w.run(view.headline)));
  if (view.contacts.length) {
    const parts = view.contacts.map((c) => (c.href ? w.link(c.href, w.run(c.text)) : w.run(c.text)));
    body.push(paragraph('Contact', parts.join(w.run(`  ${d.contactSeparator || '·'}  `))));
  }
  const paper = paperSize(d);
  const textWidth = Math.round((paper.width - d.marginLeft - d.marginRight) * TWIPS_PER_MM);
  const dateTab = `<w:tabs><w:tab w:val="right" w:pos="${textWidth}"/></w:tabs>`;

  for (const s of view.sections) {
    const breakProp = s.breakBefore ? '<w:pageBreakBefore/>' : '';
    if (s.title) body.push(paragraph('Heading1', w.run(s.title), breakProp));
    lines(s.lines, s.isList && (s.design.listStyle === 'bullets' || s.design.listStyle === 'columns'));
    for (const e of s.entries) {
      const [lead, second] = e.orgFirst ? [e.subtitle, e.title] : [e.title, e.subtitle];
      const first = lead || second;
      const detail = [lead ? second : '', e.location, e.level].filter(Boolean).join(', ');
      if (first || e.dates) {
        const date = e.dates
          ? w.run(`\t${e.dates}`, { color: e.design.mutedColor }).replace('<w:rPr>', '<w:rPr><w:b w:val="0"/>')
          : '';
        body.push(
          paragraph('Heading2', w.run(first) + date, `${e.breakBefore ? '<w:pageBreakBefore/>' : ''}${dateTab}`),
        );
      }
      if (detail || e.url) {
        const url = e.url
          ? e.url.href
            ? w.link(e.url.href, w.run(e.url.text, { underline: true }))
            : w.run(e.url.text)
          : '';
        const style = { italic: e.design.subtitleStyle === 'italic' };
        body.push(
          paragraph('EntryDetail', (detail ? w.run(detail, style) : '') + (detail && url ? w.run(', ') : '') + url),
        );
      }
      for (const f of e.fields) body.push(paragraph('Normal', w.run(f.label ? `${f.label}: ${f.value}` : f.value)));
      lines(e.body);
    }
  }

  const mm = (n: number) => Math.round(n * TWIPS_PER_MM);
  const landscape = paper.width > paper.height ? ' w:orient="landscape"' : '';
  const section = `<w:sectPr><w:pgSz w:w="${mm(paper.width)}" w:h="${mm(paper.height)}"${landscape}/><w:pgMar w:top="${mm(d.marginTop)}" w:right="${mm(d.marginRight)}" w:bottom="${mm(d.marginBottom)}" w:left="${mm(d.marginLeft)}" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>`;
  const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  const files: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${type}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${type}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${type}.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="${type}.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'docProps/core.xml': `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(view.name ? `${view.name} – Resume` : doc.name)}</dc:title><dc:creator>${esc(view.name)}</dc:creator><dc:language>${esc(doc.lang)}</dc:language></cp:coreProperties>`,
    'word/document.xml': `${XML}<w:document ${W}><w:body>${body.join('')}${section}</w:body></w:document>`,
    'word/styles.xml': styles(d),
    'word/numbering.xml': numbering(d, numberedLists),
    'word/settings.xml': `${XML}<w:settings ${W}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    'word/_rels/document.xml.rels': w.relationships(),
  };
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(xml)])));
  return new Blob([zip], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}
