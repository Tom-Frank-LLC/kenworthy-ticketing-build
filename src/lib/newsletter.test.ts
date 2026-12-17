import { describe, expect, it } from 'vitest';
import { DEFAULT_POPUP_DESCRIPTION, popupDescription, popupDue, popupHeading, type PopupCandidate } from './newsletter';

const live: PopupCandidate = { id: 'n1', is_live: true, popup: true, popup_until: null, pageCount: 6 };
const none = { dismissedId: null, seenId: null };

describe('popupDue', () => {
  it('offers a live newsletter with the popup on', () => {
    expect(popupDue(live, none)).toBe(true);
  });

  it('offers nothing when there is no newsletter, it is down, the popup is off or it has no pages', () => {
    expect(popupDue(null, none)).toBe(false);
    expect(popupDue({ ...live, is_live: false }, none)).toBe(false);
    expect(popupDue({ ...live, popup: false }, none)).toBe(false);
    expect(popupDue({ ...live, pageCount: 0 }, none)).toBe(false);
  });

  it('stops after the end date, counting the whole last day in Moscow', () => {
    const until = { ...live, popup_until: '2027-01-31' };
    // 11 pm Pacific on the 31st is already 1 Feb in UTC; still the 31st here.
    expect(popupDue(until, { ...none, now: new Date('2027-02-01T07:00:00Z') })).toBe(true);
    // 1 am Pacific on 1 Feb.
    expect(popupDue(until, { ...none, now: new Date('2027-02-01T09:00:00Z') })).toBe(false);
  });

  it('respects "Don\'t show this again" for this newsletter only', () => {
    expect(popupDue(live, { dismissedId: 'n1', seenId: null })).toBe(false);
    expect(popupDue(live, { dismissedId: 'last-year', seenId: null })).toBe(true);
  });

  it('does not ask twice in one visit', () => {
    expect(popupDue(live, { dismissedId: null, seenId: 'n1' })).toBe(false);
  });
});

describe('popupHeading', () => {
  it('uses the popup wording, falling back to the title when it is blank', () => {
    expect(popupHeading({ title: '100 Year Anniversary Letter', popup_heading: 'Our End of Year letter' })).toBe(
      'Our End of Year letter',
    );
    expect(popupHeading({ title: '100 Year Anniversary Letter', popup_heading: null })).toBe('100 Year Anniversary Letter');
    expect(popupHeading({ title: '100 Year Anniversary Letter', popup_heading: '  ' })).toBe('100 Year Anniversary Letter');
  });
});

describe('popupDescription', () => {
  it('fills in the page count', () => {
    expect(popupDescription(DEFAULT_POPUP_DESCRIPTION, 6)).toBe('Our letter to the community, 6 pages.');
    expect(popupDescription('{pages} pages, {pages} smiles', 2)).toBe('2 pages, 2 smiles');
  });

  it('is empty, so hidden, when emptied', () => {
    expect(popupDescription('  ', 6)).toBe('');
  });
});
