const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const english = require('../src/locales/en/recovery.json');

function prepare(root) {
  const metadata = JSON.parse(
    execFileSync('cargo', ['metadata', '--manifest-path', 'recovery/Cargo.toml', '--locked', '--format-version', '1'], {
      cwd: root,
      windowsHide: true,
      maxBuffer: 32 * 1024 * 1024,
    }).toString('utf8'),
  );
  const sections = [{ key: 'licenseNoticesTitle' }, { key: 'licenseNoticesIntro', variables: { url: 'https://github.com/timbornemann/Open-Git-Control' } }];
  for (const pkg of metadata.packages
    .filter((p) => p.name !== 'ogc-recovery')
    .sort((a, b) => `${a.name}@${a.version}`.localeCompare(`${b.name}@${b.version}`))) {
    const directory = path.dirname(pkg.manifest_path);
    const license = pkg.license ? { key: 'dependencyLicense', variables: { license: pkg.license } } : { key: 'dependencyLicenseIncluded' };
    sections.push('', '='.repeat(80), `${pkg.name}@${pkg.version}`, license, pkg.repository || '');
    const licenses = fs.readdirSync(directory, { withFileTypes: true }).filter((e) => e.isFile() && /^(license|licence|copying|notice)([._-]|$)/i.test(e.name));
    if (!licenses.length && !pkg.license) throw new Error(`Recovery dependency has no license information: ${pkg.name}`);
    for (const entry of licenses) {
      const file = path.join(directory, entry.name);
      if (fs.statSync(file).size <= 1024 * 1024) sections.push(entry.name, fs.readFileSync(file, 'utf8'));
    }
  }
  const destination = path.join(root, 'recovery/THIRD_PARTY_NOTICES.txt');
  // Keep the downloadable document readable. The helper embeds the same sections
  // once and translates only the entries explicitly marked as our own text.
  fs.writeFileSync(path.join(root, 'recovery/THIRD_PARTY_NOTICES.json'), JSON.stringify(sections));
  const plain = sections.map((entry) => (typeof entry === 'string' ? entry : english[entry.key].replace(/\{(\w+)\}/g, (_, key) => entry.variables[key])));
  fs.writeFileSync(destination, `${plain.join('\n')}\n`);
  return destination;
}
module.exports = { prepare };
