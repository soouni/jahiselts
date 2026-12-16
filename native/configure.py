"""Install the GPS overlays into the pinned, generated Capacitor projects."""
import json
import plistlib
import shutil
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[1]
native = root / 'native'
platform = sys.argv[1]
if platform == 'android':
    project = root / 'android/app/src/main'
    java = project / 'java/ee/parnjoe/jaht'
    for source in (native / platform).glob('HuntGps*.java'):
        shutil.copyfile(source, java / source.name)
    (java / 'MainActivity.java').write_text('''package ee.parnjoe.jaht;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HuntGpsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
''')
    ns = 'http://schemas.android.com/apk/res/android'
    ET.register_namespace('android', ns)
    tag = lambda name: '{' + ns + '}' + name
    manifest = project / 'AndroidManifest.xml'
    xml = ET.parse(manifest)
    app = xml.find('application')
    app.set(tag('allowBackup'), 'false')
    if not any(s.get(tag('name')) == '.HuntGpsService' for s in app.findall('service')):
        ET.SubElement(app, 'service', {tag('name'): '.HuntGpsService', tag('exported'): 'false',
                     tag('foregroundServiceType'): 'location', tag('stopWithTask'): 'false'})
    existing = {p.get(tag('name')) for p in xml.findall('uses-permission')}
    for permission in ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'FOREGROUND_SERVICE',
                       'FOREGROUND_SERVICE_LOCATION', 'POST_NOTIFICATIONS']:
        name = 'android.permission.' + permission
        if name not in existing:
            ET.SubElement(xml.getroot(), 'uses-permission', {tag('name'): name})
    ET.indent(xml, '    ')
    xml.write(manifest, encoding='utf-8', xml_declaration=True)
elif platform == 'ios':
    base = root / 'ios/App'
    app = base / 'App'
    plist = app / 'Info.plist'
    info = plistlib.loads(plist.read_bytes())
    info['NSLocationWhenInUseUsageDescription'] = (
        'Kui jagad asukohta, näevad seda käimasoleva jahi osalejad ka siis, kui telefon on lukus.')
    info['UIBackgroundModes'] = ['location']
    plist.write_bytes(plistlib.dumps(info, sort_keys=False))
    scene = app / 'Base.lproj/Main.storyboard'
    scene.write_text(scene.read_text().replace('customClass="CAPBridgeViewController" customModule="Capacitor"',
                                              'customClass="HuntBridgeViewController" customModule="App" customModuleProvider="target"'))
    project = base / 'App.xcodeproj/project.pbxproj'
    content = project.read_text()
    for i, source in enumerate(sorted((native / platform).glob('*.swift'))):
        shutil.copyfile(source, app / source.name)
        name = source.name
        ref = f'A14C250000000000000000{i:02X}'
        build = f'A14C251000000000000000{i:02X}'
        if ref in content:
            continue
        additions = {
            '/* Begin PBXBuildFile section */': f'\n\t\t{build} /* {name} in Sources */ = {{isa = PBXBuildFile; fileRef = {ref} /* {name} */; }};',
            '/* Begin PBXFileReference section */': f'\n\t\t{ref} /* {name} */ = {{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = {name}; sourceTree = "<group>"; }};',
            '\t\t\t\t504EC3071FED79650016851F /* AppDelegate.swift */,': f'\n\t\t\t\t{ref} /* {name} */,',
            '\t\t\t\t504EC3081FED79650016851F /* AppDelegate.swift in Sources */,': f'\n\t\t\t\t{build} /* {name} in Sources */,',
        }
        for marker, add in additions.items():
            assert marker in content, marker
            content = content.replace(marker, marker + add, 1)
    project.write_text(content)
    lock = json.loads((root / 'package.json').read_text())
    version = lock['devDependencies']['@capacitor/ios']
    spm = base / 'CapApp-SPM/Package.swift'
    content = spm.read_text()
    import re
    content, count = re.subn(r'(capacitor-swift-pm\.git", )(?:from|exact): "[0-9.]+"',
                             lambda m: m[1]+f'exact: "{version}"', content)
    assert count == 1
    spm.write_text(content)
else:
    raise SystemExit('Specify android or ios')
