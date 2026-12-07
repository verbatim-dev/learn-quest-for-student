<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep spaced-review scheduling in a pure, independently tested helper so answer outcomes update review dates consistently.
- Register browser agent tools only in the screen that owns their controls, and keep their invocation telemetry fail-open with static tool names, outcomes, and durations.
- Keep quiz validation in a pure, independently tested schema module and call the AI Gateway only from server-only helpers so credentials stay off-browser.
