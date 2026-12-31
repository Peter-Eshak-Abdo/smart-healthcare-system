import { useCases } from '../svg.mjs';

export default {
  'usecase-global': () => useCases({
    title: 'Smart Healthcare System: use cases of all roles',
    left: { Patient: ['rec', 'book', 'pick', 'share', 'ask'], Doctor: ['clinic', 'visit', 'sign'] },
    right: { Pharmacist: ['scan', 'disp'], Paramedic: ['find', 'prof'], Administrator: ['appr', 'audit', 'health', 'back'] },
    cases: {
      rec: ['View own medical record', 'l'], book: ['Book an appointment', 'l'], pick: ['Show a pickup code', 'l'], share: ['Share or withdraw access', 'l'], ask: ['Ask the AI assistant', 'l'],
      clinic: ['Run the clinic queue', 'l'], visit: ['Record a visit and diagnosis', 'l'], sign: ['Sign a prescription', 'l'],
      scan: ['Verify a prescription', 'r'], disp: ['Dispense medicines', 'r'], find: ['Identify a patient', 'r'], prof: ['Read the emergency profile', 'r'],
      appr: ['Approve staff licences', 'r'], audit: ['Search the audit log', 'r'], health: ['Watch system health', 'r'], back: ['Make and test backups', 'r'],
    },
  }),
  'usecase-patient': () => useCases({
    title: 'Patient',
    left: { Patient: ['reg', 'card', 'book', 'rx', 'med', 'share', 'ask', 'scan', 'log'] },
    cases: {
      reg: ['Create an account', 'l'], card: ['Open the emergency card', 'l'], book: ['Book an appointment', 'l'], rx: ['Follow prescriptions', 'l'], med: ['Set medicine reminders', 'l'], share: ['Give a doctor access', 'l'], ask: ['Describe symptoms to the assistant', 'l'], scan: ['Photograph a lab result or box', 'l'], log: ['See who opened the record', 'l'],
      nid: ['Check the National ID', 'r'], off: ['Use it without internet', 'r'], conf: ['Check for a double booking', 'r'], qr: ['Get a one-time pickup code', 'r'], price: ['Compare prices and alternatives', 'r'], step: ['Confirm identity again', 'r'], red: ['Emergency warning and 123', 'r'], consent: ['Agree to AI processing', 'r'], rev: ['Withdraw access', 'r'],
    },
    links: [['reg', 'nid', 'include'], ['off', 'card', 'extend'], ['book', 'conf', 'include'], ['qr', 'rx', 'extend'], ['price', 'med', 'extend'], ['share', 'step', 'include'], ['red', 'ask', 'extend'], ['scan', 'consent', 'include'], ['rev', 'log', 'extend']],
  }),
  'usecase-doctor': () => useCases({
    title: 'Doctor',
    left: { Doctor: ['hours', 'queue', 'red', 'visit', 'dx', 'rx', 'dict', 'cancel'] },
    cases: {
      hours: ['Publish clinic hours', 'l'], queue: ['Call the next patient', 'l'], red: ['Redeem a share code', 'l'], visit: ['Open a patient record', 'l'], dx: ['Record a coded diagnosis', 'l'], rx: ['Write a prescription', 'l'], dict: ['Dictate visit notes', 'l'], cancel: ['Cancel own prescription', 'l'],
      note: ['Notify the patient', 'r'], grant: ['Check the access grant', 'r'], sum: ['Read an AI summary', 'r'], icd: ['Search ICD-10', 'r'], safe: ['Check allergies and interactions', 'r'], seal: ['Sign with Ed25519', 'r'], soap: ['Draft SOAP notes with AI', 'r'], why: ['Give a reason', 'r'],
    },
    links: [['queue', 'note', 'include'], ['visit', 'grant', 'include'], ['sum', 'visit', 'extend'], ['dx', 'icd', 'include'], ['rx', 'safe', 'include'], ['rx', 'seal', 'include'], ['soap', 'dict', 'extend'], ['cancel', 'why', 'include']],
  }),
  'usecase-pharmacist': () => useCases({
    title: 'Pharmacist',
    left: { Pharmacist: ['scan', 'paper', 'disp', 'part', 'hist', 'fraud'] },
    right: { Patient: ['otp'] },
    cases: {
      scan: ['Scan the pickup code', 'l'], paper: ['Type the paper code', 'l'], disp: ['Dispense medicines', 'l'], part: ['Dispense a part', 'l'], hist: ['See dispensing history', 'l'], fraud: ['Report a suspicious prescription', 'l'],
      seal: ['Check signature and expiry', 'r'], otp: ['Prove presence by SMS or face', 'r'], cons: ['Confirm counselling', 'r'], rem: ['Create dose reminders', 'r'], qty: ['Update remaining quantity', 'r'], flag: ['Raise a security flag', 'r'],
    },
    links: [['scan', 'seal', 'include'], ['paper', 'otp', 'include'], ['disp', 'cons', 'include'], ['part', 'qty', 'include'], ['rem', 'disp', 'extend'], ['fraud', 'flag', 'include']],
  }),
  'usecase-paramedic': () => useCases({
    title: 'Paramedic and emergency staff',
    left: { Paramedic: ['id', 'qr', 'face', 'prof', 'call', 'ext', 'close'] },
    right: { Patient: ['tell'], Administrator: ['review'] },
    cases: {
      id: ['Search by National ID', 'l'], qr: ['Scan the emergency card', 'l'], face: ['Match a face', 'l'], prof: ['Read the critical profile', 'l'], call: ['Call an emergency contact', 'l'], ext: ['Extend the session once', 'l'], close: ['Close the session', 'l'],
      why: ['State the reason', 'r'], open: ['Open a 60-minute session', 'r'], tell: ['Be told about the access', 'r'], audit: ['Write to the audit log', 'r'], review: ['Review the access later', 'r'],
    },
    links: [['id', 'why', 'include'], ['qr', 'open', 'include'], ['face', 'open', 'include'], ['open', 'tell', 'include'], ['prof', 'audit', 'include'], ['close', 'review', 'extend']],
  }),
  'usecase-admin': () => useCases({
    title: 'Administrator',
    left: { Administrator: ['kpi', 'lic', 'role', 'susp', 'fac', 'audit', 'er', 'flag', 'health', 'back'] },
    cases: {
      kpi: ['Watch key figures', 'l'], lic: ['Approve or refuse a licence', 'l'], role: ['Request a role change', 'l'], susp: ['Suspend an account', 'l'], fac: ['Manage facilities', 'l'], audit: ['Search and export the audit log', 'l'], er: ['Review emergency access', 'l'], flag: ['Handle security flags', 'l'], health: ['Watch system health', 'l'], back: ['Make a backup', 'l'],
      note: ['Notify the person', 'r'], two: ['Second administrator agrees', 'r'], out: ['End all sessions', 'r'], chain: ['Check the hash chain', 'r'], keys: ['See masked AI keys', 'r'], test: ['Read the backup back', 'r'], down: ['Download with password', 'r'],
    },
    links: [['role', 'two', 'include'], ['lic', 'note', 'include'], ['susp', 'out', 'include'], ['audit', 'chain', 'include'], ['keys', 'health', 'extend'], ['back', 'test', 'include'], ['down', 'back', 'extend']],
  }),
};
