# Hiring assistant walkthrough

**DRAFT, for the maintainers**

1. Open a Jira story describing a ranking service. The story alone omits the hiring purpose, so the check can ask
   for a fact before reaching a verdict. The parent epic says the model ranks CVs for recruiters.
   [Sample work items](../../src/sample.js) · [Question flow](../../test/issue-panel.test.js)
2. Open **EU AI Act check** on the story. Teamwork Graph supplies the hiring context. The panel shows **High-risk**
   under Annex III, point 4(a), with the duties that apply to the role, their start dates and articles.
   [Graph context tests](../../test/twg-handlers.test.js) · [Classification tests](../../../tests/test_forge_api.py)
3. Open **Plan the duties as sub-tasks**. Review the proposed work, then create the sub-tasks with each duty's
   legal start date and a link to the article. [Plan tests](../../test/plan.test.js)
4. Save the check and have an independent colleague record the review. The workflow gate can block a transition
   until the current result is reviewed. [Review gate](../REVIEW_GATE.md)
5. In Confluence, use **Create system dossier** on the system's design page. The draft uses Annex IV and highlights
   the facts that still need to be supplied. [Dossier tests](../../test/dossier.test.js)
6. Export the register to CSV and open the offline verifier. With a configured signing key after signed exports
   are deployed, the verifier can also confirm the file matches the version signed by that installation.
   [CSV tests](../../test/evidence.test.js) · [Offline verifier](../../verify/verify.html) · [Signed exports PR](https://github.com/maxprojects08-sys/actpath-forge/pull/87)
