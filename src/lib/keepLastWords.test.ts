import { describe, it, expect } from 'vitest';
import { keepLastWordsTogether } from './richText';

const NB = ' ';

describe('keepLastWordsTogether', () => {
  it('joins the last three words of a paragraph', () => {
    expect(keepLastWordsTogether('<p>secures the future of the arts on the Palouse.</p>'))
      .toBe(`<p>secures the future of the arts on${NB}the${NB}Palouse.</p>`.replace(/ /g, '&nbsp;'));
  });

  it('stops before the tail gets too wide for a phone', () => {
    const out = keepLastWordsTogether('<p>one two extraordinarily-long-final-word</p>');
    expect(out).toBe('<p>one two extraordinarily-long-final-word</p>');
  });

  it('reaches across a link or bold run at the end', () => {
    const out = keepLastWordsTogether('<p>Please <a href="mailto:x@y.z">send us email</a> now</p>');
    expect(out).toBe('<p>Please <a href="mailto:x@y.z">send us&nbsp;email</a>&nbsp;now</p>');
  });

  it('does not cross a line break the author typed', () => {
    const out = keepLastWordsTogether('<p>PO Box 8126<br>Moscow, ID</p>');
    expect(out).toBe('<p>PO Box 8126<br>Moscow,&nbsp;ID</p>');
  });

  it('handles each list item on its own', () => {
    const out = keepLastWordsTogether('<ul><li><p>DTC #: 0361</p></li><li><p>Tax ID #: 82</p></li></ul>');
    expect(out).toBe('<ul><li><p>DTC&nbsp;#:&nbsp;0361</p></li><li><p>Tax ID&nbsp;#:&nbsp;82</p></li></ul>');
  });

  it('leaves a single word and empty input alone', () => {
    expect(keepLastWordsTogether('<p>Hello</p>')).toBe('<p>Hello</p>');
    expect(keepLastWordsTogether('')).toBe('');
  });
});
