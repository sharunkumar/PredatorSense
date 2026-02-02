#!/usr/bin/env bun

import { Command } from 'commander';
import { ecWrite, ecRead } from './ec';

const program = new Command();

program
    .name('predatorsense-cli')
    .description('A CLI tool to control PredatorSense fan settings on Linux.')
    .version('1.0.0');

const GPU_FAN_MODE_CONTROL = 0x21;
const GPU_AUTO_MODE = 0x50;
const GPU_TURBO_MODE = 0x60;
const GPU_MANUAL_MODE = 0x70;
const GPU_MANUAL_SPEED_CONTROL = 0x3A;
const COOL_BOOST_CONTROL = 0x10;
const COOL_BOOST_ON = 0x01;
const COOL_BOOST_OFF = 0x00;
const CPU_FAN_MODE_CONTROL = 0x22;
const CPU_AUTO_MODE = 0x54;
const CPU_TURBO_MODE = 0x58;
const CPU_MANUAL_MODE = 0x5C;
const CPU_MANUAL_SPEED_CONTROL = 0x37;

enum FanMode {
    Auto,
    Turbo,
    Manual
}

async function getFanMode(controlAddr: number): Promise<FanMode | string> {
    const value = await ecRead(controlAddr);
    if (controlAddr === CPU_FAN_MODE_CONTROL) {
        if (value === 84 || value === 0) return FanMode.Auto;
        if (value === 88) return FanMode.Turbo;
        if (value === 92 || value === 93) return FanMode.Manual;
    } else if (controlAddr === GPU_FAN_MODE_CONTROL) {
        if (value === 80 || value === 0) return FanMode.Auto;
        if (value === 96) return FanMode.Turbo;
        if (value === 112) return FanMode.Manual;
    }
    return `Unknown (${value})`;
}

async function getCoolBoostStatus(): Promise<boolean> {
    return (await ecRead(COOL_BOOST_CONTROL)) === 1;
}

async function getFanSpeed(speedAddr: number): Promise<number> {
    return await ecRead(speedAddr);
}

const cpu = program.command('cpu').description('Control CPU fan settings');
const gpu = program.command('gpu').description('Control GPU fan settings');
const coolboost = program.command('coolboost').description('Control CoolBoost');

cpu.command('auto')
    .description('Set CPU fan to auto mode')
    .action(async () => {
        await ecWrite(CPU_FAN_MODE_CONTROL, CPU_AUTO_MODE);
        console.log('CPU fan set to auto mode.');
    });

cpu.command('turbo')
    .description('Set CPU fan to turbo mode')
    .action(async () => {
        await ecWrite(CPU_FAN_MODE_CONTROL, CPU_TURBO_MODE);
        console.log('CPU fan set to turbo mode.');
    });

cpu.command('manual <speed>')
    .description('Set CPU fan to manual mode with a specific speed (0-255)')
    .action(async (speedStr: string) => {
        const speed = parseInt(speedStr, 10);
        if (isNaN(speed) || speed < 0 || speed > 255) {
            console.error('Invalid speed. Must be a number between 0 and 255.');
            process.exit(1);
        }
        await ecWrite(CPU_FAN_MODE_CONTROL, CPU_MANUAL_MODE);
        await ecWrite(CPU_MANUAL_SPEED_CONTROL, speed);
        console.log(`CPU fan set to manual with speed ${speed}.`);
    });

gpu.command('auto')
    .description('Set GPU fan to auto mode')
    .action(async () => {
        await ecWrite(GPU_FAN_MODE_CONTROL, GPU_AUTO_MODE);
        console.log('GPU fan set to auto mode.');
    });

gpu.command('turbo')
    .description('Set GPU fan to turbo mode')
    .action(async () => {
        await ecWrite(GPU_FAN_MODE_CONTROL, GPU_TURBO_MODE);
        console.log('GPU fan set to turbo mode.');
    });

gpu.command('manual <speed>')
    .description('Set GPU fan to manual mode with a specific speed (0-255)')
    .action(async (speedStr: string) => {
        const speed = parseInt(speedStr, 10);
        if (isNaN(speed) || speed < 0 || speed > 255) {
            console.error('Invalid speed. Must be a number between 0 and 255.');
            process.exit(1);
        }
        await ecWrite(GPU_FAN_MODE_CONTROL, GPU_MANUAL_MODE);
        await ecWrite(GPU_MANUAL_SPEED_CONTROL, speed);
        console.log(`GPU fan set to manual with speed ${speed}.`);
    });

coolboost.command('on')
    .description('Turn CoolBoost on')
    .action(async () => {
        await ecWrite(COOL_BOOST_CONTROL, COOL_BOOST_ON);
        console.log('CoolBoost turned on.');
    });

coolboost.command('off')
    .description('Turn CoolBoost off')
    .action(async () => {
        await ecWrite(COOL_BOOST_CONTROL, COOL_BOOST_OFF);
        console.log('CoolBoost turned off.');
    });

coolboost.command('toggle')
    .description('Toggle CoolBoost on or off')
    .action(async () => {
        const currentStatus = await getCoolBoostStatus();
        if (currentStatus) {
            await ecWrite(COOL_BOOST_CONTROL, COOL_BOOST_OFF);
            console.log('CoolBoost turned off.');
        } else {
            await ecWrite(COOL_BOOST_CONTROL, COOL_BOOST_ON);
            console.log('CoolBoost turned on.');
        }
    });

program.command('status')
    .description('Get current fan and coolboost status')
    .action(async () => {
        try {
            const cpuMode = await getFanMode(CPU_FAN_MODE_CONTROL);
            const gpuMode = await getFanMode(GPU_FAN_MODE_CONTROL);
            const coolboostStatus = await getCoolBoostStatus();
            
            console.log('--- PredatorSense Status ---');
            if (typeof cpuMode === 'string') {
                 console.log(`CPU Fan Mode: ${cpuMode}`);
            } else {
                let cpuFanSpeed = "N/A";
                if(cpuMode == FanMode.Manual) {
                    cpuFanSpeed = (await getFanSpeed(CPU_MANUAL_SPEED_CONTROL)).toString();
                }
                console.log(`CPU Fan Mode: ${FanMode[cpuMode]} ${cpuMode == FanMode.Manual ? `(Speed: ${cpuFanSpeed})` : ""}`);
            }

            if (typeof gpuMode === 'string') {
                 console.log(`GPU Fan Mode: ${gpuMode}`);
            } else {
                 let gpuFanSpeed = "N/A";
                if(gpuMode == FanMode.Manual) {
                    gpuFanSpeed = (await getFanSpeed(GPU_MANUAL_SPEED_CONTROL)).toString();
                }
                console.log(`GPU Fan Mode: ${FanMode[gpuMode]} ${gpuMode == FanMode.Manual ? `(Speed: ${gpuFanSpeed})` : ""}`);
            }

            console.log(`CoolBoost: ${coolboostStatus ? 'On' : 'Off'}`);
            console.log('--------------------------');

        } catch (error: any) {
            console.error(`Error getting status: ${error.message}`);
            process.exit(1);
        }
    });

async function main() {
    if (process.getuid && process.getuid() !== 0) {
        console.error('This script requires root privileges to access the EC. Please run with sudo.');
        process.exit(1);
    }
    await program.parseAsync(process.argv);
}

main();
