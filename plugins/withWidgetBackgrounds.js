const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

/**
 * Bundles the widget artwork (Workout backgrounds and the Motivation scenic collection) into the
 * expo-widgets extension (`ExpoWidgetsTarget`) as one asset catalog, so the widgets load it with
 * `Image(assetName)` from their own bundle: no App Group copy, no snapshot payload, available
 * offline and while the app is closed. Only the optimized JPEGs are packaged.
 *
 * Must be applied BEFORE `expo-widgets` in the plugin list: config-plugin mods run in reverse
 * order of application, so this Xcode mod then runs after the one that creates the target.
 */
const TARGET = 'ExpoWidgetsTarget';
const CATALOG = 'WidgetBackgrounds.xcassets';
const SOURCES = [path.join('assets', 'widgets', 'workout', 'optimized'), path.join('assets', 'widgets', 'motivation', 'optimized')];

function writeCatalog(projectRoot, iosRoot) {
  const catalog = path.join(iosRoot, TARGET, CATALOG);
  fs.rmSync(catalog, { recursive: true, force: true });
  fs.mkdirSync(catalog, { recursive: true });
  fs.writeFileSync(path.join(catalog, 'Contents.json'), JSON.stringify({ info: { author: 'xcode', version: 1 } }, null, 2));
  const images = SOURCES.flatMap(dir => fs.readdirSync(path.join(projectRoot, dir)).filter(file => /^(Workout|Motivation)[A-Za-z]+\.jpg$/.test(file)).map(file => ({ dir, file })))
    .sort((a, b) => a.file.localeCompare(b.file));
  for (const { dir, file } of images) {
    const set = path.join(catalog, `${path.basename(file, '.jpg')}.imageset`);
    fs.mkdirSync(set, { recursive: true });
    fs.copyFileSync(path.join(projectRoot, dir, file), path.join(set, file));
    // Single-scale artwork: the widget always resizes it to fill, so one rendition is enough.
    fs.writeFileSync(path.join(set, 'Contents.json'), JSON.stringify({ images: [{ filename: file, idiom: 'universal' }], info: { author: 'xcode', version: 1 } }, null, 2));
  }
  return images.map(image => image.file);
}

function addCatalogToTarget(project) {
  const targets = project.pbxNativeTargetSection();
  const targetUuid = Object.keys(targets).find(key => !key.endsWith('_comment') && String(targets[key].name).replace(/"/g, '') === TARGET);
  if (!targetUuid) throw new Error(`withWidgetBackgrounds: ${TARGET} not found. List this plugin before expo-widgets.`);
  const group = project.pbxGroupByName(TARGET);
  const groupKey = Object.keys(project.hash.project.objects.PBXGroup).find(key => project.hash.project.objects.PBXGroup[key] === group);
  if (!groupKey) throw new Error(`withWidgetBackgrounds: ${TARGET} group not found.`);
  const fileRefs = project.pbxFileReferenceSection();
  if (Object.values(fileRefs).some(ref => ref && typeof ref === 'object' && String(ref.path).replace(/"/g, '') === CATALOG)) return;
  const phases = project.hash.project.objects.PBXResourcesBuildPhase ?? {};
  const target = targets[targetUuid];
  const hasResources = (target.buildPhases ?? []).some(phase => phases[phase.value]);
  if (!hasResources) project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', targetUuid);
  project.addResourceFile(CATALOG, { target: targetUuid, lastKnownFileType: 'folder.assetcatalog' }, groupKey);
}

const withWidgetBackgrounds = config => {
  config = withDangerousMod(config, ['ios', async config => {
    writeCatalog(config.modRequest.projectRoot, config.modRequest.platformProjectRoot);
    return config;
  }]);
  return withXcodeProject(config, config => {
    addCatalogToTarget(config.modResults);
    return config;
  });
};

module.exports = withWidgetBackgrounds;
module.exports.writeCatalog = writeCatalog;
module.exports.CATALOG = CATALOG;
module.exports.addCatalogToTarget = addCatalogToTarget;
