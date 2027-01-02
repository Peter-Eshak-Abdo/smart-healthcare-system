import { context, dataFlow } from '../svg.mjs';

export default {
  'dfd-level-0': () => context('Smart Healthcare System',
    [['Patient', 'bookings, symptoms, orders, proof of payment', 'record, codes, receipts'], ['Doctor', 'diagnoses, prescriptions', 'history, safety alerts'], ['Secretary', 'arrivals, payments, days off', 'queue, no medical data'], ['Pharmacist and pharmacy team', 'quantities, stock, order steps', 'verified prescription, orders'], ['Paramedic', 'ID, card or face', 'critical profile']],
    [['Administrator', 'approvals, backups', 'audit log, health'], ['AI providers', 'structured answer', 'text without names'], ['Payment company', 'signed result', 'amount and order number'], ['Push services, SMS', '', 'title and link only'], ['Till of a pharmacy', 'stock, order steps', 'orders without names']]),
  'dfd-level-1': () => dataFlow([
    { id: '1.0', name: 'Sign in and check permission', people: [['All eight roles', 'account, password']], stores: [['D1', 'users, practitioners', 'role, state', 'both']] },
    { id: '2.0', name: 'Manage appointments', people: [['Patient', 'chosen time', 'both'], ['Doctor, secretary', 'hours, queue, days off', 'both']], stores: [['D2', 'appointments, schedules', 'booking', 'both'], ['D7', 'outbox, notifications', 'message']] },
    { id: '3.0', name: 'Keep the medical record', people: [['Patient', 'allergies, consent', 'both'], ['Doctor', 'notes, diagnoses', 'both']], stores: [['D3', 'medical records, visits', 'record', 'both'], ['D6', 'system logs', 'who read it']] },
    { id: '4.0', name: 'Check and sign prescriptions', people: [['Doctor', 'medicines, doses', 'both']], stores: [['D3', 'medical records, visits', 'allergies', 'out'], ['D4', 'prescriptions, dispensations', 'signed copy'], ['D7', 'outbox, notifications', 'message']] },
    { id: '5.0', name: 'Verify and dispense', people: [['Pharmacist', 'code, quantities', 'both']], stores: [['D4', 'prescriptions, dispensations', 'quantities', 'both'], ['D6', 'system logs', 'audit entry']] },
    { id: '6.0', name: 'Emergency access', people: [['Paramedic', 'ID, card or face', 'both']], stores: [['D3', 'medical records, visits', 'critical data', 'out'], ['D5', 'emergency sessions', 'session', 'both'], ['D6', 'system logs', 'audit entry']] },
    { id: '7.0', name: 'AI assistant and vision', people: [['Patient', 'symptoms, photo', 'both'], ['AI providers', 'text without names', 'both']], stores: [['D9', 'assistant sessions', 'conversation', 'both']] },
    { id: '8.0', name: 'Messages and reminders', people: [['All eight roles', 'title and link', 'out']], stores: [['D7', 'outbox, notifications', 'what to send', 'out']] },
    { id: '9.0', name: 'Administer and back up', people: [['Administrator', 'decisions, reports', 'both']], stores: [['D1', 'users, practitioners', 'approval', 'both'], ['D6', 'system logs', 'chain check', 'both'], ['D8', 'backups', 'encrypted file', 'both']] },
    { id: '10.0', name: 'Take and return money', people: [['Patient', 'method, proof', 'both'], ['Payment company', 'signed result', 'both']], stores: [['D10', 'payments, ledger', 'state, lines', 'both'], ['D6', 'system logs', 'audit entry']] },
    { id: '11.0', name: 'Sell and deliver medicines', people: [['Patient', 'cart, address', 'both'], ['Pharmacy team', 'stock, steps', 'both']], stores: [['D4', 'prescriptions, dispensations', 'quantities', 'both'], ['D11', 'orders, stock, shifts', 'packs', 'both']] },
  ]),
};
