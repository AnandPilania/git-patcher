import { Router } from 'express';
import { getProject, getPatchText } from '@git-patcher/core';

export const gistRouter = Router();

/**
 * Create a GitHub gist from a saved patch. The GitHub personal access
 * token is supplied per-request by the client (kept in the browser's
 * settings, never persisted server-side) so this server never stores a
 * credential capable of acting on the user's GitHub account.
 */
gistRouter.post('/:id/saved/:patchId/gist', async (req, res, next) => {
  try {
    await getProject(req.params.id);
    const { entry, text } = await getPatchText(req.params.id, req.params.patchId);
    const { token, public: isPublic = false } = req.body;

    if (!token || !token.trim()) {
      const err = new Error('GitHub token is required to create a gist');
      throw err;
    }

    const fileName = entry.name.replace(/[^a-zA-Z0-9._-]/g, '-') + '.patch';

    const response = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({
        description: entry.description || entry.name,
        public: !!isPublic,
        files: {
          [fileName]: { content: text },
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`GitHub API error (${response.status}): ${body.slice(0, 300)}`);
    }

    const gist = await response.json();
    res.status(201).json({
      url: gist.html_url,
      id: gist.id,
    });
  } catch (err) {
    next(err);
  }
});
