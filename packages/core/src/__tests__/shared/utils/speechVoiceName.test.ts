import { speechVoiceName } from '@shared/utils/speechVoiceName';

it.each([
  ['george', { name: 'George' }],
  ['flux-aisha-en', { name: 'Aisha', language: 'en' }],
  ['aura-2-thalia-en', { name: 'Thalia', language: 'en' }],
  ['en_paul_neutral', { name: 'Paul, neutral', language: 'en' }],
  ['en-US-Harper:MAI-Voice-2', { name: 'Harper', language: 'en-US' }],
  // An id that says nothing plainly is shown as it is.
  ['af_heart', { name: 'af_heart' }], ['8ef4a238714b45718ce04243307c57a7', { name: '8ef4a238714b45718ce04243307c57a7' }]
])('names %s', (id, name) => { expect(speechVoiceName(id)).toEqual(name); });
