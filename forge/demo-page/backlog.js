// The example backlog that the page's X-ray searches: 48 work items of a web shop with its own warehouses, support team and
// HR team. Most have nothing to do with AI, some mention it, and a few describe what the AI Act regulates without saying
// "AI". `expect` is what the X-ray has to find: record.mjs checks it against the engine. No `expect`: it must be left out.
const PROJECTS = { Web: 'WEB', Support: 'SUP', HR: 'HR', Operations: 'OPS', Marketing: 'MKT', Finance: 'FIN', IT: 'IT', Security: 'SEC' };

/** @type {[project: keyof PROJECTS, number: number, summary: string, description: string, expect?: object][]} */
const WORK = [
  ['Web', 90, 'Log in with your face', 'Let customers log in to the app with facial recognition instead of a password.', { outcome: 'question', question: 'biometric_verification', label: 'HIGH-RISK', provision: 'Annex III point 1(a)', saysAi: false }],
  ['Marketing', 71, 'Product videos in twelve languages', 'We are building a tool that reads our product videos aloud with synthetic voices in twelve languages.', { outcome: 'finding', label: 'TRANSPARENCY', provision: 'Article 50(2)' }],
  ['IT', 112, 'Renew the certificate of the shop', 'It runs out on 14 January.'],
  ['HR', 83, 'Report after every video meeting', 'We want to buy meeting software that reads from the camera which employees look unhappy or angry, and tells their manager.', { outcome: 'finding', label: 'PROHIBITED', provision: 'Article 5(1)(f)', saysAi: false }],
  ['Finance', 44, 'Hold suspicious card payments', 'A machine learning model scores card payments and holds the ones that look like fraud.', { outcome: 'general' }],
  ['Operations', 97, 'Label printer stops after 200 labels', 'The one at gate 4. A restart helps for an hour.'],
  ['HR', 81, 'Workshop about AI at work', 'Book a room and a speaker for March.'],
  ['Web', 88, 'Checkout button is cut off on small phones', 'Seen on phones that are 320 pixels wide.'],
  ['HR', 78, 'Sort the applicants for the spring jobs', 'We are building a tool that ranks applicants by how well their CV fits the job, so recruiters see the best ten first.', { outcome: 'finding', label: 'HIGH-RISK', provision: 'Annex III point 4(a)', saysAi: false }],
  ['Operations', 95, 'Spot damaged boxes', 'Computer vision finds damaged boxes on the conveyor belt.', { outcome: 'general' }],
  ['Marketing', 69, 'Winter sale page', 'Goes live on 27 December at 08:00.'],
  ['Support', 141, 'Shorter replies for returns', 'Customers ask the same three things after every reply.'],
  ['Web', 86, 'Group reviews by topic', 'Machine learning groups product reviews by topic, such as size or colour.', { outcome: 'general' }],
  ['Finance', 41, 'Pay later for private customers', 'A model predicts from past orders whether a customer will pay, and sets their credit limit.', { outcome: 'finding', label: 'HIGH-RISK', provision: 'Annex III point 5(b)', saysAi: false }],
  ['IT', 109, 'Move the file server', 'To the new data centre, on a weekend.'],
  ['HR', 76, 'We read applications ourselves', 'We decided not to use AI here. Two recruiters read every application.', { outcome: 'no-ai' }],
  ['Marketing', 66, 'Winter coats without a photo shoot', 'We are building an AI that generates photos of people wearing our winter coats.', { outcome: 'finding', label: 'TRANSPARENCY', provision: 'Article 50(2)' }],
  ['Operations', 91, 'Parcels per day', 'A predictive model estimates how many parcels each warehouse gets next week.', { outcome: 'general' }],
  ['Support', 138, 'Where is my parcel?', 'We are building a chatbot that tells customers where their parcel is.', { outcome: 'finding', label: 'TRANSPARENCY', provision: 'Article 50(1)' }],
  ['Web', 83, 'Find products despite typos', 'A language model corrects typing mistakes in the search box.', { outcome: 'general' }],
  ['Finance', 38, 'Rounding error in the VAT report', 'One cent too much on every tenth invoice.'],
  ['Security', 14, 'Know shoplifters at the door', 'We are building our own facial recognition database of shoplifters from photos that we scrape from social media.', { outcome: 'finding', label: 'PROHIBITED', provision: 'Article 5(1)(e)', saysAi: false }],
  ['HR', 73, 'New parental leave rules', 'Update the page for staff and tell all team leads.'],
  ['IT', 106, 'Coding assistant for the web team', 'Buy ten licences of an AI coding assistant.', { outcome: 'general' }],
  ['Operations', 88, 'Who gets the busy shifts', 'We are testing an AI that assigns shifts to workers based on how they performed last month.', { outcome: 'finding', label: 'HIGH-RISK', provision: 'Annex III point 4(b)' }],
  ['Web', 79, 'Similar products', 'A recommendation engine shows similar products on every product page.', { outcome: 'general' }],
  ['Marketing', 63, 'Post for the blog: AI in web shops', 'Write a blog post about AI in web shops, 800 words.'],
  ['Support', 133, 'Phone menu: returns first', 'Most callers want to return something.'],
  ['Support', 131, 'Bonus for the best agents', 'The new tool scores how each employee performs in chat, and the score decides who gets the bonus.', { outcome: 'finding', label: 'HIGH-RISK', provision: 'Annex III point 4(b)', saysAi: false }],
  ['IT', 103, 'Printers on floor 2', 'Replace all three.'],
  ['Finance', 35, 'Reminder for unpaid invoices', 'Send it after 14 days instead of 30.'],
  ['HR', 70, 'Who is ready for promotion', 'We want to buy an AI that reads the performance reviews and suggests whom to promote.', { outcome: 'question', question: 'annex_iii_area', label: 'HIGH-RISK', provision: 'Annex III point 4(b)' }],
  ['Operations', 84, 'Stock count in week 2', 'By hand, in all four halls.'],
  ['Web', 74, 'Size chart opens behind the menu', 'Only in Safari.'],
  ['Marketing', 60, '500 tote bags', 'Same print as last year.'],
  ['IT', 100, 'Spam in the shared inboxes', 'Machine learning sorts the spam out of our shared inboxes.', { outcome: 'general' }],
  ['Support', 127, 'Phone line after 18:00', 'A voicebot from our phone company answers customers in the evening.', { outcome: 'finding', label: 'TRANSPARENCY', provision: 'Article 50(1)' }],
  ['Security', 11, 'New badges for the warehouse', 'The old ones open every door.'],
  ['HR', 67, 'Payroll moves to the new provider', 'First pay slips in February.'],
  ['Finance', 32, 'Close the books for November', 'Two bank statements are still missing.'],
  ['Web', 71, 'Show the delivery date', 'On the product page, not only in the basket.'],
  ['Operations', 80, 'Shelves for the new hall', '120 metres, before the end of January.'],
  ['IT', 97, 'Long incident threads', 'We are building an AI that sums up long incident threads in three lines.', { outcome: 'general' }],
  ['Marketing', 57, 'Cookie banner in Dutch', 'The second sentence is still in English.'],
  ['HR', 64, 'Checklist for the first day', 'New people wait two hours for their laptop.'],
  ['Security', 8, 'Test the backup', 'Restore one shop from the copy of last night.'],
  ['Support', 119, 'Opening hours at Christmas', 'Put them on the contact page.'],
  ['Finance', 29, 'New contract with the parcel service', 'The old one ends in March.'],
];

/** Work items in the shape of the example tickets, newest first. */
export const BACKLOG = WORK.map(([project, number, summary, description, expect]) => {
  const key = `${PROJECTS[project]}-${number}`;
  return { id: key, key, project, summary, description, expect };
});
