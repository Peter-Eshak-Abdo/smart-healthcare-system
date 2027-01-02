# Chapter 5: Conclusion

## 5.1 Project Summary and Key Technical Achievements

The project set out to let medical information follow the patient, with the patient's consent and in a form that can be checked. The result is a working system in which one visit can be followed from beginning to end: a patient books, the doctor sees the allergy, the dangerous medicine is stopped, the prescription is signed, the pharmacist proves that it is genuine and dispenses it once, and an ambulance crew would find the new facts a minute later.

The main technical achievements are:

1. **One set of rules for all clients.** Eight roles, two client programs and one service share contracts that are checked by the compiler and by tests. Clients cannot reach medical data directly.
2. **A verifiable prescription.** Canonical JSON and Ed25519 make a prescription provable for anybody with the public key. Codes that work once prevent double dispensing.
3. **A hybrid assistant that puts rules first.** Twenty danger rules in Egyptian Arabic and English understand negation, old events and signs that are spread over several messages. The model works only behind them and in front of another filter.
4. **An emergency path with accountability.** Three ways to identify a patient, a profile limited in content and time, notice to the patient and review by an administrator.
5. **Correctness under competition.** Booking, dispensing, codes and reminders are protected by transactions, and tests let two users collide on purpose.
6. **Operation with free services.** Several model keys, a message queue, encrypted backups with a weekly restore drill, and a page that shows the state of each part.
7. **Money that can be explained.** One state machine for every way of paying, thirty special cases with a test each, and a ledger in which a changed line is noticed.
8. **The daily work of a clinic and a pharmacy.** Queue, follow-up rule, stock, orders and a link for tills, without giving anybody a view of a medical record who does not need one.
9. **A complete Arabic interface.** Right to left, in everyday Egyptian Arabic, on desktop and phone, with checked contrast.

{tab:objective-result} returns to the objectives of Chapter 1.

[[table: objective-result | 0.5,2.6,3.4]] Objectives and results
| No. | Objective | Result |
|---|---|---|
| O1 | One record for every permitted role | Reached for the functions in scope |
| O2 | Access controlled by the patient, with a log | Reached; the patient sees each opening |
| O3 | Prescriptions that cannot be changed or used twice | Reached; shown by tamper tests |
| O4 | Critical facts within seconds | Reached with National ID and card; the face function needs a larger test |
| O5 | Assistant that never plays down danger | Reached for the tested phrases; no rule set is complete |
| O6 | Complete Arabic interface | Reached |
| O7 | Operation that survives failures | Reached in tests; restore on the real project not yet practised |
| O8 | Automated evidence for each role | See section 4.2 for the exact state of each site |
| O9 | Daily work of clinic and pharmacy | Reached; the card company and OneSignal wait for real accounts |

**What we learned.** The hardest faults were not in complicated algorithms but at the borders: between two programs with different ideas of a field, between a server and a browser that draw the same page, between a failure and an empty list. The message "check your internet connection" hid the real cause, an address that could not be reached. For safety, rules that a person can read and test proved more useful than a model that nobody can explain.

## 5.2 Limitations and Future Work

### 5.2.1 Limitations

[[table: limitations | 1.5,5]] Known limitations
| Area | Limitation |
|---|---|
| Legal | No licence of the Personal Data Protection Centre, no registered data protection officer, no permit for storing data abroad. Only fictitious data may be used |
| Rights of the person | No export of all data, no closing of an account by the user, no automatic deletion, no accounts for parents |
| Medical content | Rules were not reviewed by a clinical pharmacist or emergency physician; no maximum dose, dose for children or check for pregnancy |
| Daily limit | The free database plan allows 50,000 reads a day; when they are used up, nobody can sign in until the next morning |
| Dispensing | The pharmacist sees the allergies, but only the signature of the doctor is blocked by them |
| Face recognition | Tested with 16 photos only; no protection against a photo in front of the camera during an emergency search |
| Prices | From an open list of 20 June 2026, not from the Drug Authority |
| Second factor | Available but not compulsory in the demonstration |
| Messages | No SMS provider; OneSignal has no account yet; push to a real Android phone was not tested |
| Free plans | The service sleeps when idle; reminders can be late |
| Users | No study with patients, doctors or pharmacists from outside the team |
| Payment | InstaPay transfers are confirmed by a person; Paymob was not run with a real merchant account; real use needs a contract and an accountant |
| Speech | In browsers, the speech service of the browser's maker is used |
| Not built | Video visits, own couriers, a direct link to laboratories |

### 5.2.2 Roadmap


[[table: roadmap | 1.2,3.7,1.6]] Plan for future work
| Stage | Work | Condition |
|---|---|---|
| 1. Safety (first three months) | Review of all rules by a clinical pharmacist; maximum doses, children and pregnancy; test of the assistant with a large set of real phrases | A medical partner |
| 2. Law (at the same time) | Licence, data protection officer, contracts; export, closing of accounts, deletion after fixed periods, consent of parents | Legal advice |
| 3. Pilot (three to six months) | One clinic and two pharmacies in Ismailia with agreed participants; measuring time, errors and satisfaction | Stages 1 and 2; hosting in Egypt or a permit |
| 4. Connection | Exchange with the national insurance system in the HL7 FHIR format; laboratory results | Agreement of the authority |
| 5. Growth | Paid hosting, point-in-time recovery, external security test, iPhone application | Financing |
