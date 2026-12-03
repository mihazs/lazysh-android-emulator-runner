import * as exec from '@actions/exec';
import * as io from '@actions/io';
import { installAndroidSdk } from '../src/sdk-installer';

jest.mock('@actions/exec');
jest.mock('@actions/io');
jest.mock('@actions/core');
jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  existsSync: jest.fn(() => true),
}));

const runPackage = jest.mocked(exec.getExecOutput);
const success = { exitCode: 0, stdout: '', stderr: '' };
const install = () => installAndroidSdk('36', '36', 'default', 'x86_64', 0);

beforeEach(() => {
  jest.mocked(io.mkdirP).mockResolvedValue(undefined);
  runPackage.mockReset().mockResolvedValue(success);
});

it('retries each affected package in place after a malformed archive', async () => {
  runPackage
    .mockResolvedValueOnce({
      ...success,
      exitCode: 1,
      stderr: 'Error on ZipFile unknown archive',
    })
    .mockResolvedValueOnce(success)
    .mockResolvedValueOnce({
      ...success,
      exitCode: 1,
      stderr: 'Archive is not a ZIP archive',
    });

  await install();

  expect(runPackage.mock.calls.map(([, args]) => args)).toEqual([
    ['--install', 'emulator', '--channel=0'],
    ['--install', 'emulator', '--channel=0'],
    ['--install', 'system-images;android-36;default;x86_64', '--channel=0'],
    ['--install', 'system-images;android-36;default;x86_64', '--channel=0'],
  ]);
});

it.each([
  ['Error on ZipFile unknown archive', 3],
  ['No space left on device', 1],
])('fails after %s with a bounded attempt count', async (stderr, attempts) => {
  runPackage.mockResolvedValue({ ...success, exitCode: 1, stderr });

  await expect(install()).rejects.toThrow('SDK package emulator install failed with exit code 1');
  expect(runPackage).toHaveBeenCalledTimes(attempts);
});
