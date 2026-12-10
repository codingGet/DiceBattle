// 构建并发布到 GitHub Pages（gh-pages 分支）。用法：npm run deploy
// 子路径取仓库名：https://<用户>.github.io/<仓库>/
import { execSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const sh = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const out = (cmd) => execSync(cmd).toString().trim();

const remote = out('git remote get-url origin');
const repo = remote.replace(/\.git$/, '').split('/').pop();
const base = `/${repo}/`;

console.log(`构建中，base = ${base}`);
sh('npx vite build', { env: { ...process.env, BASE_PATH: base } });

const dist = join(process.cwd(), 'dist');
writeFileSync(join(dist, '.nojekyll'), ''); // 让 Pages 原样提供文件
rmSync(join(dist, '.git'), { recursive: true, force: true });
const git = (c) => sh(`git ${c}`, { cwd: dist });
git('init -q -b gh-pages');
git('add -A');
git(`-c user.name="deploy" -c user.email="deploy@users.noreply.github.com" commit -q -m "Deploy ${new Date().toISOString()}"`);
git(`push -f "${remote}" gh-pages`);
rmSync(join(dist, '.git'), { recursive: true, force: true });
console.log(`已发布：https://${out('gh api user --jq .login').toLowerCase()}.github.io/${repo}/`);
