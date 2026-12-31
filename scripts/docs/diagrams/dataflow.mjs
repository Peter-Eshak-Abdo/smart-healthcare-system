import { context, dataFlow } from '../svg.mjs';

export default {
  'dfd-level-0': () => context('Smart Healthcare System',
    [['Patient', 'bookings, symptoms, consent', 'record, codes, reminders'], ['Doctor', 'diagnoses, prescriptions', 'history, safety alerts'], ['Pharmacist', 'code, quantities given', 'verified prescription'], ['Paramedic', 'ID, card or face', 'critical profile']],
    [['Administrator', 'approvals, backups', 'audit log, health'], ['AI providers', 'structured answer', 'text without names'], ['Message services (FCM, SMS)', '', 'title and link only']]),
  'dfd-level-1': () => dataFlow([
    { id: '1.0', name: 'Sign in and check permission', people: [['All five roles', 'account, password']], stores: [['D1', 'users, practitioners', 'role, state', 'both']] },
    { id: '2.0', name: 'Manage appointments', people: [['Patient', 'chosen time', 'both'], ['Doctor', 'clinic hours', 'both']], stores: [['D2', 'appointments, schedules', 'booking', 'both'], ['D7', 'outbox, notifications', 'message']] },
    { id: '3.0', name: 'Keep the medical record', people: [['Patient', 'allergies, consent', 'both'], ['Doctor', 'notes, diagnoses', 'both']], stores: [['D3', 'medical records, visits', 'record', 'both'], ['D6', 'system logs', 'who read it']] },
    { id: '4.0', name: 'Check and sign prescriptions', people: [['Doctor', 'medicines, doses', 'both']], stores: [['D3', 'medical records, visits', 'allergies', 'out'], ['D4', 'prescriptions, dispensations', 'signed copy'], ['D7', 'outbox, notifications', 'message']] },
    { id: '5.0', name: 'Verify and dispense', people: [['Pharmacist', 'code, quantities', 'both']], stores: [['D4', 'prescriptions, dispensations', 'quantities', 'both'], ['D6', 'system logs', 'audit entry']] },
    { id: '6.0', name: 'Emergency access', people: [['Paramedic', 'ID, card or face', 'both']], stores: [['D3', 'medical records, visits', 'critical data', 'out'], ['D5', 'emergency sessions', 'session', 'both'], ['D6', 'system logs', 'audit entry']] },
    { id: '7.0', name: 'AI assistant and vision', people: [['Patient', 'symptoms, photo', 'both'], ['AI providers', 'text without names', 'both']], stores: [['D9', 'assistant sessions', 'conversation', 'both']] },
    { id: '8.0', name: 'Messages and reminders', people: [['All five roles', 'title and link', 'out']], stores: [['D7', 'outbox, notifications', 'what to send', 'out']] },
    { id: '9.0', name: 'Administer and back up', people: [['Administrator', 'decisions, reports', 'both']], stores: [['D1', 'users, practitioners', 'approval', 'both'], ['D6', 'system logs', 'chain check', 'both'], ['D8', 'backups', 'encrypted file', 'both']] },
  ]),
};
