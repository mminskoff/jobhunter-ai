---
name: application-answers
description: Draft answers to job application questions ("Why do you want to work here?", "What made you apply?", "Tell us something not on your resume", "Describe a project you're proud of") for Michael's job search, using only his verified resume facts and the saved job posting, within the form's word or character limit. Use when he pastes or screenshots an application question, or asks for help with a free-text field on an application.
---

# Application answers

Draft short, specific answers to free-text application questions. Every claim about Michael's work must be true and traceable. A strong answer connects one or two real accomplishments to what this specific job asks for.

## 1. Gather context

Run the helper with the job link, or with company and title words:

```bash
npx tsx .claude/skills/application-answers/context.ts "<job URL or 'Company title words'>"
```

It prints the saved job's description and every verified resume fact with its id (for example `[AB-1]`). It is read-only.

- If it finds no job, ask Michael for the link or the pasted description. Don't guess what the role involves.
- If it lists several close matches, confirm which role he's applying to.
- Also read `.claude/skills/application-answers/stated-facts.md`: facts Michael has told you himself, which may be used too.

Get the exact question text and its limit (words or characters) from his message or screenshot. If there's no stated limit, aim for 80–120 words.

## 2. Pick what to say

1. Find the two or three things the posting cares about most (the role summary and the first few requirements).
2. For each, find the verified fact or stated fact that best matches it. Prefer a specific result with a number over a general claim.
3. Choose one main story. One well-chosen example beats a list of everything.

## 3. Truthfulness rules (non-negotiable)

- Claims about his work, skills, numbers, employers, titles or dates come only from the verified facts or `stated-facts.md`. Paraphrase them; don't upgrade them ("led" stays "led", "100+" stays "100+").
- If the posting asks for something he doesn't have (for example managing contractors, image models, infrastructure experience), don't claim it. Leave it out of the answer, and tell Michael about the gap separately so he can decide.
- Enthusiasm and motivation are his to state. Write them in his voice, but don't invent personal history ("I've always dreamed of…") unless he said it. If his reason for wanting the company would make the answer stronger, ask him for it.
- JobHunter: describe it exactly as `stated-facts.md` does. He designed it and directed an AI coding agent to build it. It is not multi-agent.
- Don't mention the layoff unless he asks to.

## 4. Write it

- First person, plain and warm, no buzzwords ("passionate", "leverage", "synergy", "rockstar").
- Open with the connection between him and the role, not with throat-clearing ("I am writing to…").
- Name the company and something specific from the posting, so it couldn't be pasted into another application unchanged.
- End on what he'd do there, or why it matters to him.

## 5. Check before showing

- Count words with a command; don't estimate: `printf '%s' "<answer>" | wc -w`. For character limits use `wc -m`. Stay under the limit.
- Re-read each sentence against the facts. Remove anything you can't point to a fact id or stated fact for.

## 6. Reply

- The answer, ready to paste, in a quote block.
- Its word (or character) count, and the limit.
- A shorter version if the limit is tight or unknown.
- One line naming any requirement he doesn't have evidence for, if relevant.

Never fill in or submit the form yourself. Michael pastes the answer and submits.

## Michael's standing preferences

- Resume: for design systems, agentic or AI roles, send `Michael_Minskoff_Resume.pdf` as-is; tailor lightly only when the job leans elsewhere. Mention this if he asks which resume to attach.
- If he states a new fact about himself while you work, offer to add it to `stated-facts.md` with today's date.
