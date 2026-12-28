/**
 * A reply cut off at its output ceiling, read by the trailer extractor
 * (ADR 2026-11-05, amendment 2026-12-17b): the engine's notice is set aside
 * before the frames are found, and only the frame the ceiling cut reads
 * `cut-off`. Made-up text: Alice.
 */
import { extractWorkshopReplyControls, hasWorkshopEditOfferText, hasWorkshopFileEditText, hasWorkshopMemoryProposalText } from '@/utils/workshopReplyControls';
import { findWorkshopReplyTrailerFrames, markWorkshopReplyCutOffFrame } from '@/utils/workshopReplyTrailerFrames';
import { workshopReplyCutOff } from '@/application/services/workshop/WorkshopReplyCutOff';
import { AGENT_RUN_TRUNCATED_FIXED_SUFFIX, AGENT_RUN_TRUNCATED_SUFFIX } from '@shared/constants/agentRunTruncation';

const TAG = 'prose-minion-file-edit';
const OPEN = { memoryOpen: false, fileEditsOpen: true } as const;
const CUT = { ...OPEN, cutOff: workshopReplyCutOff('length') };
const passageSearch = '<prose-minion-passage-search><question>Where does Alice wait?</question><group>chapters</group></prose-minion-passage-search>';
const create = `<${TAG}><group>characters</group><path>characters/alice.md</path><why>Tea.</why><create># Alice\n\nTea at six`;
const closed = `<${TAG}><group>characters</group><path>characters/hatter.md</path><why>Tea.</why><create># Hatter</create></${TAG}>`;

describe('the frame a cut-off reply ends inside (amendment 2026-12-17b)', () => {
  it('is decided from the finish reason alone', () => {
    expect(workshopReplyCutOff('length')).toBe(true);
    for (const reason of [undefined, 'stop', 'provider-interrupted', 'tool_calls']) {
      expect(workshopReplyCutOff(reason)).toBe(false);
    }
  });

  it('sets the engine\'s notice aside, so the unclosed frame does not swallow it', () => {
    const controls = extractWorkshopReplyControls(`Here.\n\n${create}${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT);
    expect(controls.fileEdits?.rejections).toEqual(['cut-off']);
    expect(controls.rest).toBe('Here.');
    expect(controls.truncationNotice).toBe(AGENT_RUN_TRUNCATED_SUFFIX);
    // The kept frame for Try again is the persona's text only.
    expect(controls.trailerFrames?.[0].frame.inner).not.toContain('Response truncated');
  });

  it.each([AGENT_RUN_TRUNCATED_SUFFIX, AGENT_RUN_TRUNCATED_FIXED_SUFFIX])('sets aside whichever notice the engine wrote, and puts that one back', (suffix) => {
    const controls = extractWorkshopReplyControls(`Here.\n\n${closed}\n<${TAG}${suffix}`, CUT);
    expect(controls.fileEdits?.proposals).toHaveLength(1);
    expect(controls.fileEdits?.rejections).toEqual(['cut-off']);
    expect(controls.truncationNotice).toBe(suffix);
    expect(controls.redacted.endsWith(suffix)).toBe(true);
    expect(controls.rest).toBe('Here.');
  });

  it('without the run\'s word, the unclosed frame is malformed, and the notice is still set aside', () => {
    const controls = extractWorkshopReplyControls(`Here.\n\n${create}${AGENT_RUN_TRUNCATED_SUFFIX}`, OPEN);
    expect(controls.fileEdits?.rejections).toEqual(['malformed:unclosed']);
    expect(controls.truncationNotice).toBe(AGENT_RUN_TRUNCATED_SUFFIX);
    expect(controls.redacted).toBe(`Here.\n\n[file edit proposal removed]${AGENT_RUN_TRUNCATED_SUFFIX}`);
  });

  it('a closed frame just before the notice stays at the tail for every reader, told the cut or not', () => {
    for (const options of [{ memoryOpen: false }, CUT]) {
      const controls = extractWorkshopReplyControls(`Look.\n\n${passageSearch}${AGENT_RUN_TRUNCATED_SUFFIX}`, options);
      expect(controls.passageSearch?.request).toBeDefined();
      expect(controls.passageSearch?.rejections).toEqual([]);
      expect(controls.rest).toBe('Look.');
    }
  });

  it('only the last frame is the cut one; a closed frame before it still lands', () => {
    const controls = extractWorkshopReplyControls(`${closed}\n${create}${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT);
    expect(controls.fileEdits?.proposals).toHaveLength(1);
    expect(controls.fileEdits?.rejections).toEqual(['cut-off']);
  });

  it('a new frame cut inside its opening tag is the cut one', () => {
    const controls = extractWorkshopReplyControls(`${closed}\n<${TAG}${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT);
    expect(controls.fileEdits?.proposals).toHaveLength(1);
    expect(controls.fileEdits?.rejections).toEqual(['cut-off']);
  });

  it('a frame nested, misspelled or malformed before the cut keeps its own verdict', () => {
    const nested = `<${TAG}><group>characters</group><prose-minion-reaction>heart</prose-minion-reaction><create>Tea`;
    expect(extractWorkshopReplyControls(`${nested}${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT).fileEdits?.rejections).toEqual(['malformed:unclosed']);
    const badMarker = `<${TAG} ><group>characters</group><create>Tea`;
    expect(extractWorkshopReplyControls(`${badMarker}${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT).fileEdits?.rejections).toEqual(['malformed:tag']);
    // An inexact marker before the cut is the fault, even when the reply ends inside the frame's own closing tag.
    const attribute = `<${TAG} path="characters/alice.md"><group>characters</group><create>Tea</${TAG}`;
    expect(extractWorkshopReplyControls(`${attribute}${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT).fileEdits?.rejections).toEqual(['malformed:tag']);
    // A cut inside another kind's closing tag is no cut of this frame.
    const otherTag = `<${TAG}><group>characters</group><create>Tea</prose-minion-memory-proposal`;
    expect(extractWorkshopReplyControls(`${otherTag}${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT).fileEdits?.rejections).toEqual(['malformed:tag']);
  });

  it('a cut inside a new frame\'s tag name counts as that kind\'s cut frame, and the frames before it stay at the tail', () => {
    const controls = extractWorkshopReplyControls(`Two.\n\n${closed}\n<prose-minion-file-ed${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT);
    expect(controls.fileEdits?.proposals).toHaveLength(1);
    expect(controls.fileEdits?.rejections).toEqual(['cut-off']);
    expect(controls.rest).toBe('Two.');
  });

  it('a fragment that names no one kind is set aside, never shown and never a verdict', () => {
    for (const tail of ['<', '<prose-minion-', '</prose-minion-file-ed']) {
      const controls = extractWorkshopReplyControls(`Two.\n\n${closed}\n${tail}${AGENT_RUN_TRUNCATED_SUFFIX}`, CUT);
      expect(controls.fileEdits?.proposals).toHaveLength(1);
      expect(controls.fileEdits?.rejections).toEqual([]);
      expect(controls.rest).toBe('Two.');
    }
    // With no engine notice and no word of a cut, the fragment is the reply's own text, as before.
    expect(extractWorkshopReplyControls(`Two.\n\n${closed}\n<prose-minion-file-ed`, OPEN).fileEdits?.rejections).toEqual(['misplaced']);
  });

  it('a reader not told the cut still sets the fragment aside after the engine\'s notice, so a request before it stays at the tail', () => {
    const controls = extractWorkshopReplyControls(`Look.\n\n${passageSearch}\n<prose-minion-${AGENT_RUN_TRUNCATED_SUFFIX}`, { memoryOpen: false });
    expect(controls.passageSearch?.request).toBeDefined();
    expect(controls.passageSearch?.rejections).toEqual([]);
    const fileEdit = extractWorkshopReplyControls(`Two.\n\n${closed}\n<prose-minion-file-ed${AGENT_RUN_TRUNCATED_SUFFIX}`, OPEN);
    expect(fileEdit.fileEdits).toEqual({ kind: 'frames', proposals: [expect.anything()], rejections: [] });
  });

  it('the quick checks before staging and listing let a cut tag name through', () => {
    expect(hasWorkshopFileEditText(`Two.\n\n<prose-minion-file-ed${AGENT_RUN_TRUNCATED_SUFFIX}`)).toBe(true);
    expect(hasWorkshopEditOfferText(`Two.\n\n<prose-minion-edit-of${AGENT_RUN_TRUNCATED_SUFFIX}`)).toBe(true);
    expect(hasWorkshopMemoryProposalText(`Two.\n\n<prose-minion-memory${AGENT_RUN_TRUNCATED_SUFFIX}`)).toBe(true);
    expect(hasWorkshopFileEditText('Alice said a < b and left.')).toBe(false);
  });

  it('marks nothing when the last frame closed, or text follows it', () => {
    const frames = findWorkshopReplyTrailerFrames(closed, [TAG]);
    expect(markWorkshopReplyCutOffFrame(closed, frames)).toEqual(frames);
    expect(markWorkshopReplyCutOffFrame('', [])).toEqual([]);
  });
});
