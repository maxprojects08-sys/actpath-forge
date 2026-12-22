# Get your first ActPath verdict

You need a Jira Cloud site and a project where you can create work items. The guided tour has six short steps. An Atlassian admin may have to approve the installation.

To see a verdict first, without installing anything, [open the panel in your browser](https://actpath-forge-api.vercel.app/).

## 1. Install the app

Open the signed installation link in the README, pick your site and approve. The same installation covers Jira and Confluence on that site. [Installation link and judge quick path](../../README.md#judge-quick-path)

## 2. Create the sample work items

1. In Jira, open **Apps > AI Act register**. If Atlassian asks for access, choose **Allow access**.
2. In **Start here**, choose a project and select **Create sample work items**.

ActPath creates eight work items with the label `actpath-sample`, and the list says what each one is for:

- **Four are checked and saved while you watch:** Hiring assistant, Loan approval scoring, General-purpose AI model provider and Internal email spam filter.
- **Three wait for you to check them:** Help team leads look after support agents, Customer support chatbot, and Train the scoring model for the new ranking service.
- **One uses no AI:** Rules-only payroll export.

Nothing is created before you select the button. If something fails, the page says what and why, and offers to create only what is missing. [Expected result of each sample](SAMPLE.md)

## 3. Follow the guided tour

Select the **Open** button beside **Next: Hiring assistant**. On the work item, choose the **Apps** icon by the title, then **EU AI Act check**. The buttons there are icons: point at one to see its name. The tour is under the verdict and its buttons, on the sample work items only.

| Step | Where | Do this | You should see |
| --- | --- | --- | --- |
| 1 | Hiring assistant | Read the verdict, then open the **Why** tab. | High-risk, Annex III point 4(a), with the words of the work item next to the words of the law. |
| 2 | Help team leads look after support agents | Nobody has checked it. Opening the panel checks it. Choose **Save to work item**. | Possibly prohibited, Article 5(1)(f). |
| 3 | Customer support chatbot | Answer who built the AI, then save. | "We build it" gives transparency duties. "We use an AI built by someone else" gives minimal risk. |
| 4 | Loan approval scoring | Choose **Plan the duties as sub-tasks**, then open the **Review** tab. | A preview with one sub-task per duty, its date and its article. Nothing is created until you confirm. |
| 5 | Train the scoring model for the new ranking service | Open the **Linked work** tab. | The story does not mention hiring. Alone it would be Minimal risk. ActPath also reads its epic, so the verdict is High-risk, and the panel says which linked work it used. |
| 6 | AI Act register | Open it from the last step. | What you saved is listed, most serious first, with the date of its next duties. |

- **The panel is closed on the next work item?** A Jira admin can open the ••• menu of the EU AI Act check panel and choose **Show for all work items**.
- **End tour** closes the tour on every sample. **Show the guided tour** opens it again.

## 4. Check something of your own

- **In Jira:** open a work item that says what an AI system does, who uses it and on whom. Choose the **Apps** icon by the title, **EU AI Act check**, then **Save to work item**.
- **In Confluence:** create or open a page that describes an AI system, choose **EU AI Act check** under the page title, then **Save to page**.
- **With a question:** choose **Ask Rovo** next to the verdict. It opens Rovo chat with the ActPath agent and a question about that item.
- **For an audit:** in the AI Act register, select **Export evidence (CSV)**. [How to verify the file](../../README.md#how-to-verify)

## If something does not work

Jira admins can open **Jira settings > Apps > ActPath settings**. The setup check at the top runs by itself. It says **Ready**, or lists what to fix and where.

- **You cannot review a result:** by default, the person who reported the work item or saved the result cannot review it. On a site with one account, turn off **Independent reviewer** in ActPath settings and save. [How the review gate works](REVIEW_GATE.md)
- **Publishing to Teamwork Graph is not connected:** this is optional. Checks, saves and the register work without it.
- **You are testing on a new site:** the steps to record are in the [fresh-site verification record](../e2e/FRESH-SITE.md#what-to-record).

## Remove the samples

In the AI Act register, choose **Remove the samples** and confirm. ActPath deletes only the work items it created here, and only while they still have their sample label and title. A sample with sub-tasks stays, and so do your other work items and any Confluence page.

Legal information, not legal advice.
