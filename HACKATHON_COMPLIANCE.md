# Sarvam Year-End Hackathon Compliance Checklist

Project idea: **Resolution 01 — Read More Books**  
Working concept: a product that helps people read more and remember what they read.

Last checked: 2026-12-24  
Primary source: <https://www.sarvam.ai/year-end-hackathon>  
FAQ: <https://www.sarvam.ai/year-end-hackathon/faq>

## How to use this file

Check the boxes as we complete the project. Before submitting, resolve every item marked **Required** and verify the final submission instructions in the hackathon Discord. The public website explicitly says that the update form is for leaderboard points only, not the final submission.

## 1. Eligibility and registration

- [ ] **Required:** Register on Luma using the email we will use for all hackathon forms.
- [ ] **Required:** Join the official Sarvam Discord.
- [ ] **Required:** Obtain a Sarvam API key from Indus.
- [ ] Confirm whether we are submitting solo or as a team.
- [ ] If a team: keep the team at four or fewer people, have every teammate register on Luma, and use the exact same team name in updates.

## 2. Track fit

- [ ] **Required:** Select **Read More Books / Resolution 01** as the one main track in the final submission.
- [ ] **Required:** The product clearly helps users read more, remember what they read, or both.
- [ ] Write a one-sentence problem statement that makes the reading benefit obvious.
- [ ] Define the target reader and the specific reading behavior we are improving.
- [ ] Demonstrate the complete user loop: input a book/text → useful reading support → retention or follow-up action.
- [ ] Avoid presenting the project primarily as a generic chatbot, summarizer, or unrelated productivity tool.

Suggested positioning:

> A reading companion that makes it easier to start, understand, revisit, and remember books—especially for readers who prefer Indian languages or mixed-language interaction.

## 3. Sarvam product requirement

- [ ] **Required:** Use at least one Sarvam AI product in the working product.
- [ ] **Required:** Make a real API call from the application code; do not merely mention Sarvam in the README.
- [ ] **Required:** Keep the repository public so judges can verify product usage.
- [ ] **Required:** Document exactly which Sarvam product(s) are used, where they are used, and what value they provide.
- [ ] If using multiple products, confirm that each one is genuinely integrated and demonstrable.
- [ ] Keep API keys and secrets out of the repository; provide environment-variable setup instructions instead.

Potentially relevant Sarvam products for this idea:

- Sarvam 105B / Token Factory — conversational reading companion, questions, recall prompts, and personalization.
- Mayura / Sarvam Translate — translate or explain passages in Indian languages.
- Saaras / Dictate — voice input for notes, questions, or reading reflections.
- Bulbul — spoken summaries, pronunciation help, or audio recap.
- Document AI — parse books, PDFs, or scanned reading material where permitted.

## 4. Build and progress points

The leaderboard is worth 10% of the final score. The other 90% comes from judges reviewing the submission.

### Progress stages

- [ ] **Started (5 points):** Public repo exists and code calls at least one Sarvam API.
- [ ] **Building (15 points):** Core feature works through a live link or demo clip.
- [ ] **Shipped (25 points):** Final submission is made, README has setup steps, and there is a working link or demo video.

### Build with Sarvam — up to 30 points

- [ ] Track which Sarvam products are actually used in public code.
- [ ] Target up to three meaningful integrations (10 points each); do not add superficial integrations just for points.

### Build streak — up to 15 points

- [ ] **Required for points:** Commit to the public repository on each build day, up to five days.
- [ ] Make commits meaningful and easy to understand.
- [ ] Do not wait until the final day to make the project appear complete.

### Sharing — up to 20 points

- [ ] Share progress in up to two social posts.
- [ ] Each post is about this build and includes `@SarvamAI`, `@SarvamForDevs`, and `#SarvamYearEndHackathon`.
- [ ] Add each post through the hackathon's social-post form using the registered email.
- [ ] Keep the post links for the final checklist.

### Community — up to 10 points

- [ ] Submit one detailed, useful Sarvam product feedback report if we find a bug, rough edge, or improvement.
- [ ] Participate constructively in Discord and help other builders where possible.
- [ ] Record any approved feedback or organiser recognition.

## 5. Submission readiness

- [ ] **Required:** Public GitHub repository URL is final and accessible without credentials.
- [ ] **Required:** README includes project purpose, target user, track, feature overview, Sarvam products used, setup steps, environment variables, and run instructions.
- [ ] **Required:** Working live link or demo video is available.
- [ ] Demo shows the main user journey in a short, reliable sequence.
- [ ] Demo makes the Sarvam-powered behavior visible rather than hiding it behind unexplained output.
- [ ] README includes limitations, known issues, and any content/licensing assumptions.
- [ ] README includes team members and roles, if applicable.
- [ ] Final submission names the problem statement and selected track consistently with this file.
- [ ] **Required:** Follow the final submission format and deadline announced in Discord; the public page says details will be shared there before the deadline.
- [ ] Confirm the actual deadline/timezone in Discord. The public page lists submissions closing on Dec 30, while the FAQ says the event ends at 12 AM IST on Dec 30 and Dec 29 is the last full build day.

## 6. Quality bar for judging

These are practical best practices derived from the page's “Build. Experiment. Ship.” emphasis and the fact that judges determine 90% of the result:

- [ ] Solve one clear reading problem exceptionally well instead of building a broad collection of loosely connected features.
- [ ] Make the first useful result fast and obvious.
- [ ] Show a complete, polished happy path with sensible empty, loading, and error states.
- [ ] Include at least one feature that improves retention, such as active recall, spaced review, highlights-to-questions, or a personal reading memory.
- [ ] Test with real reading material and at least a few representative users or reading sessions.
- [ ] If supporting Indian languages, test the actual language/script and code-mixed cases in the demo.
- [ ] Report what worked, what failed, and what we learned from using Sarvam products.
- [ ] Keep the demo reproducible: seed data, sample document, fallback behavior, and clear setup instructions.
- [ ] Do not claim features, accuracy, language support, or model usage that the demo cannot substantiate.

## 7. Evidence to collect before submission

- [ ] Repository URL:
- [ ] Live app URL:
- [ ] Demo video URL:
- [ ] Selected track:
- [ ] One-sentence problem statement:
- [ ] Sarvam products used and the feature each powers:
- [ ] Registered email:
- [ ] Team name and members:
- [ ] Social post URLs:
- [ ] Product feedback URL or confirmation:
- [ ] Discord final-submission instructions checked on:
- [ ] Final deadline confirmed as:

## 8. Known ambiguities to re-check

- The page heading says “8 tracks, 8 winners,” while the FAQ refers to 9 tracks including Open Initiative. Confirm the current track list and whether Open Initiative is selectable at submission time.
- The public page does not contain the final submission form or complete submission fields. Treat Discord as the source of truth immediately before submitting.
- The page's dates should be confirmed in Discord, including the exact closing time and timezone.

## Final sign-off

- [ ] The product genuinely fits Read More Books.
- [ ] At least one Sarvam API is used in working code.
- [ ] Public repo, README, live link/demo, and final submission are ready.
- [ ] Progress updates, daily commits, and social posts have been recorded where applicable.
- [ ] Discord instructions and deadline have been checked immediately before submission.
- [ ] A final teammate review has verified every **Required** item.
