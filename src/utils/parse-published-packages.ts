// Colour and cursor codes changesets v3 prints, e.g. ESC[94m or ESC[?25l.
// eslint-disable-next-line no-control-regex -- matches terminal escape sequences
const ANSI_ESCAPE_REGEX = /\u001B\[[\d;?]*[a-z]/giu;

// changesets v3 heads the published list with "◇  Successfully published:"
// (or "staged" with --stage), then prints one package@version per line.
const SUCCESS_HEADER_REGEX = /Successfully (?:published|staged):\s*$/u;

// A package line in that list, once a leading "│" (clack's log gutter) is removed.
const LISTED_PACKAGE_REGEX = /^(?<package>@[^/\s]+\/[^@\s]+|[^@\s]+)@\S+$/u;

function readListedPackage(line: string): string | undefined {
  const candidate = line.replace(/^[│|]/u, '').trim();
  return LISTED_PACKAGE_REGEX.exec(candidate)?.groups?.package;
}

export function parsePublishedPackageNames(publishOutput: string): Set<string> {
  const publishedPackageNames = new Set<string>();
  const lines = publishOutput.replace(ANSI_ESCAPE_REGEX, '').split(/\r?\n/u);

  let inSuccessList = false;

  for (const line of lines) {
    const listedPackage: string | undefined = inSuccessList
      ? readListedPackage(line)
      : undefined;

    if (SUCCESS_HEADER_REGEX.test(line)) {
      inSuccessList = true;
    } else if (listedPackage !== undefined && listedPackage.length > 0) {
      publishedPackageNames.add(listedPackage);
    } else {
      // The list ends at the first line that is not a package.
      inSuccessList = false;
      addLegacyPublishedPackage(line, publishedPackageNames);
    }
  }

  return publishedPackageNames;
}

/** changesets v2 output: "New tag:" lines, or butterfly-prefixed success and info lines. */
function addLegacyPublishedPackage(
  line: string,
  publishedPackageNames: Set<string>,
): void {
  // Look for "New tag:" lines which indicate a package was published (monorepo format)
  const newTagRegex = /New tag:\s+(?<package>@[^/\s]+\/[^@\s]+|[^@\s]+)@\S+/u;

  // Look for published packages in success output (e.g., "🦋  @pixpilot/p11@0.0.1")
  const publishedPackageRegex = /🦋\s+(?<package>@[^/\s]+\/[^@\s]+|[^@\s]+)@\S+$/u;

  // Look for packages being published in info lines (e.g., '🦋  info Publishing "@scope/package" at "1.0.0"')
  const publishingInfoRegex =
    /🦋\s+info\s+Publishing\s+"(?<package>@[^/]+\/[^"]+|[^"]+)"\s+at\s+"[^"]+"/u;

  // Check for package@version tags first (traditional monorepo format)
  const tagMatch = newTagRegex.exec(line);
  const tagPackage = tagMatch?.groups?.package;
  if (typeof tagPackage === 'string' && tagPackage.length > 0) {
    const pkgName = tagPackage;
    publishedPackageNames.add(pkgName);
  } else {
    // Check for published packages in success output
    const publishedMatch = publishedPackageRegex.exec(line);
    const publishedPackage = publishedMatch?.groups?.package;
    if (typeof publishedPackage === 'string' && publishedPackage.length > 0) {
      const pkgName = publishedPackage;
      publishedPackageNames.add(pkgName);
    } else {
      // Check for packages being published in info lines
      const publishingMatch = publishingInfoRegex.exec(line);
      const publishingPackage = publishingMatch?.groups?.package;
      if (typeof publishingPackage === 'string' && publishingPackage.length > 0) {
        const pkgName = publishingPackage;
        publishedPackageNames.add(pkgName);
      }
    }
  }
}
