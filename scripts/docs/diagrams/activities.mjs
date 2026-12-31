import { swimlanes } from '../svg.mjs';

export default {
  'activity-patient': () => swimlanes({
    lanes: ['Patient', 'System', 'Clinic doctor'],
    steps: {
      s: [0, 0, '', 'start'], a: [0, 1, 'Sign in and open the dashboard'], b: [0, 2, 'Search by doctor, specialty or governorate'], c: [1, 2, 'Show free times from the clinic hours'],
      d: [0, 3, 'Choose a time and agree to share the record'], e: [1, 4, 'Free, and no clash?', 'choice'], f: [1, 5, 'Store the booking in one transaction'], g: [1, 6, 'Send a message to both sides'],
      h: [0, 7, 'Arrive and press "I am here"'], i: [1, 7, 'Give a queue number'], j: [2, 7, 'Start the visit'], k: [2, 8, 'Record diagnosis and sign the prescription'],
      l: [1, 9, 'Tell the patient: prescription ready'], m: [0, 9, 'Confirm identity, show the pickup code'], n: [0, 10, 'Collect the medicine and take each dose'], o: [1, 10, 'Remind at each dose time'], z: [0, 11, '', 'end'],
    },
    edges: [['s', 'a'], ['a', 'b'], ['b', 'c', '', 'flat'], ['c', 'd', '', 'into2'], ['d', 'e', '', 'side'], ['e', 'd', 'No', 'intoUp'], ['e', 'f', 'Yes'], ['f', 'g'], ['g', 'h', '', 'into2'], ['h', 'i', '', 'flat'], ['i', 'j', '', 'flat'], ['j', 'k'], ['k', 'l', '', 'into'], ['l', 'm', '', 'flat'], ['m', 'n'], ['o', 'n', '', 'flat'], ['n', 'z']],
  }),
  'activity-doctor': () => swimlanes({
    lanes: ['Doctor', 'System', 'Patient'],
    steps: {
      s: [0, 0, '', 'start'], a: [0, 1, 'Open the waiting list and start the visit'], b: [1, 1, 'Open access to the record for 24 hours'], c: [0, 2, 'Read history, allergies and AI summary'], d: [0, 3, 'Write notes and an ICD-10 diagnosis'], e: [0, 4, 'Add medicines and doses'],
      f: [1, 4, 'Check allergies, interactions and illnesses'], g: [1, 5, 'Is there a blocking alert?', 'choice'], h: [0, 5, 'Change the medicine'], i: [1, 6, 'Is there a warning?', 'choice'], j: [0, 6, 'Give a written reason'], k: [0, 7, 'Press "Sign"'], l: [1, 8, 'Repeat all checks and sign with Ed25519'], m: [1, 9, 'Store it, write the audit entry, send a message'], n: [2, 9, 'Receive "prescription ready"'], z: [1, 10, '', 'end'],
    },
    edges: [['s', 'a'], ['a', 'b', '', 'flat'], ['b', 'c', '', 'into'], ['c', 'd'], ['d', 'e'], ['e', 'f', '', 'flat'], ['f', 'g'], ['g', 'h', 'Yes', 'flat'], ['h', 'e'], ['g', 'i', 'No'], ['i', 'j', 'Yes', 'flat'], ['j', 'k'], ['i', 'k', 'No', 'into'], ['k', 'l', '', 'into'], ['l', 'm'], ['m', 'n', '', 'flat'], ['m', 'z']],
  }),
  'activity-pharmacist': () => swimlanes({
    lanes: ['Patient', 'Pharmacist', 'System'],
    steps: {
      s: [0, 0, '', 'start'], a: [0, 1, 'Show the pickup code or a paper prescription'], b: [1, 1, 'Scan or type the code'], c: [2, 1, 'Read the code'], d: [2, 2, 'Is the code genuine and unused?', 'choice'], e: [1, 2, 'See "not valid" and refuse'], x: [1, 3, '', 'end'],
      f: [2, 3, 'Check seal, state, licence and expiry'], g: [2, 4, 'All four pass?', 'choice'], h: [2, 5, 'Reserve the prescription for this pharmacy'], i: [1, 6, 'Choose quantity and batch, confirm counselling'], j: [2, 7, 'Is this quantity left?', 'choice'], n: [1, 7, 'Enter a smaller quantity'], k: [2, 8, 'Record it and update what remains'], l: [2, 9, 'Create dose times and tell the patient'], m: [0, 9, 'Receive the medicine and the message'], z: [0, 10, '', 'end'],
    },
    edges: [['s', 'a'], ['a', 'b', '', 'flat'], ['b', 'c', '', 'flat'], ['c', 'd'], ['d', 'e', 'No', 'flat'], ['e', 'x'], ['d', 'f', 'Yes'], ['f', 'g'], ['g', 'x', 'No', 'intoUp'], ['g', 'h', 'Yes'], ['h', 'i', '', 'into2'], ['i', 'j', '', 'side'], ['j', 'n', 'No', 'flat'], ['n', 'i'], ['j', 'k', 'Yes'], ['k', 'l'], ['l', 'm', '', 'flat'], ['m', 'z']],
  }),
  'activity-paramedic': () => swimlanes({
    lanes: ['Paramedic', 'System', 'Patient and administrator'],
    steps: {
      s: [0, 0, '', 'start'], a: [0, 1, 'Choose the reason, for example "unconscious"'], b: [0, 2, 'Give National ID, card code or face'], c: [1, 3, 'Is there a match?', 'choice'], d: [0, 3, 'Try another way or treat as unknown'], e: [1, 4, 'Open a session for 60 minutes'], f: [1, 5, 'Write to the audit log'], g: [2, 5, 'Patient is told who opened the profile'],
      h: [1, 6, 'Show blood type, allergies, illnesses, medicines'], i: [0, 6, 'Treat and call an emergency contact'], j: [0, 7, 'Is more time needed?', 'choice'], k: [1, 7, 'Extend once by 30 minutes'], l: [0, 8, 'Close the session'], m: [1, 9, 'Block the profile again'], n: [2, 9, 'Administrator reviews the access'], z: [2, 10, '', 'end'],
    },
    edges: [['s', 'a'], ['a', 'b'], ['b', 'c', '', 'side'], ['c', 'd', 'No', 'flat'], ['d', 'b'], ['c', 'e', 'Yes'], ['e', 'f'], ['f', 'g', '', 'flat'], ['f', 'h'], ['h', 'i', '', 'flat'], ['i', 'j'], ['j', 'k', 'Yes', 'flat'], ['k', 'l', '', 'into'], ['j', 'l', 'No'], ['l', 'm', '', 'into'], ['m', 'n', '', 'flat'], ['n', 'z']],
  }),
  'activity-admin': () => swimlanes({
    lanes: ['Administrator', 'System', 'Applicant'],
    steps: {
      s: [2, 0, '', 'start'], a: [2, 1, 'Register with a licence number'], b: [1, 1, 'Create an account that waits for approval'], c: [0, 2, 'Open the approval list'], d: [0, 3, 'Compare the licence with the syndicate register'], e: [0, 4, 'Is the licence valid?', 'choice'], f: [1, 4, 'Activate the role and its permissions'], g: [2, 4, 'Receive "account approved" and work'],
      h: [0, 5, 'Refuse with a reason'], i: [1, 5, 'Keep the account closed'], j: [1, 6, 'Write every decision to the audit log'], k: [0, 6, 'Check audit log, system health and backups'], l: [0, 7, 'Is something wrong?', 'choice'], m: [0, 8, 'Suspend, test a backup or call the operator'], z: [1, 8, '', 'end'],
    },
    edges: [['s', 'a'], ['a', 'b', '', 'flat'], ['b', 'c', '', 'into'], ['c', 'd'], ['d', 'e'], ['e', 'f', 'Yes', 'flat'], ['f', 'g', '', 'flat'], ['e', 'h', 'No'], ['h', 'i', '', 'flat'], ['i', 'j'], ['j', 'k', '', 'flat'], ['k', 'l'], ['l', 'm', 'Yes'], ['l', 'z', 'No', 'side'], ['m', 'z', '', 'flat']],
  }),
};
