import fs from 'fs';
import { exec } from 'child_process';

const EC_IO_FILE = '/sys/kernel/debug/ec/ec0/io';

function checkEcFile(): Promise<void> {
    return new Promise((resolve, reject) => {
        fs.access(EC_IO_FILE, fs.constants.F_OK, (err) => {
            if (err) {
                console.log(`${EC_IO_FILE} not found. Trying to load ec_sys module...`);
                exec('modprobe ec_sys write_support=1', (modprobeErr, stdout, stderr) => {
                    if (modprobeErr) {
                        console.error('Failed to load ec_sys module. Please ensure you have the module and run with sudo.');
                        console.error(stderr);
                        return reject(modprobeErr);
                    }
                    console.log('ec_sys module loaded. You might need to restart the application.');
                    resolve();
                });
            } else {
                resolve();
            }
        });
    });
}

function checkPermissions(): Promise<void> {
    return new Promise((resolve, reject) => {
        fs.access(EC_IO_FILE, fs.constants.R_OK | fs.constants.W_OK, (err) => {
            if (err) {
                reject(new Error('Permission denied. Please run this command with sudo.'));
            } else {
                resolve();
            }
        });
    });
}

async function initialize(): Promise<void> {
    await checkEcFile();
    await checkPermissions();
}

export async function ecWrite(address: number, value: number): Promise<void> {
    await initialize();
    const fd = fs.openSync(EC_IO_FILE, 'r+');
    try {
        const readBuffer = Buffer.alloc(1);
        fs.readSync(fd, readBuffer, 0, 1, address);
        const oldValue = readBuffer[0];

        if (value !== oldValue) {
            console.log(`Address: 0x${address.toString(16)}`);
            console.log(`  Before: ${oldValue}`);
            console.log(`  After:  ${value}`);
            const writeBuffer = Buffer.from([value]);
            fs.writeSync(fd, writeBuffer, 0, 1, address);
        } else {
            console.log(`Address: 0x${address.toString(16)}`);
            console.log(`  Value was not changed: ${value}`);
        }
    } finally {
        fs.closeSync(fd);
    }
}

export async function ecRead(address: number): Promise<number> {
    await initialize();
    const fd = fs.openSync(EC_IO_FILE, 'r');
    try {
        const buffer = Buffer.alloc(1);
        fs.readSync(fd, buffer, 0, 1, address);
        return buffer[0];
    } finally {
        fs.closeSync(fd);
    }
}
