#!/usr/bin/env node 

import path from 'path'
import fs from 'fs/promises'
import crypto from 'crypto' // for SHA-1 hash
import { diffLines} from 'diff';
import { Command } from 'commander';

const program = new Command();

class Zarvis {
     
    constructor(repoPath = '.') {
        this.repoPath = path.join(repoPath, '.zarvis'); //zarvis
        this.objectsPath = path.join(this.repoPath, 'objects'); //zarvis/objects
        this.headPath = path.join(this.repoPath, 'HEAD'); // .zarvis/HEAD
        this.indexPath = path.join(this.repoPath, 'index'); // .zarvis/index
        this.init();
    }

    async init() {
        await fs.mkdir(this.objectsPath, {recursive: true});
        try{
            await fs.writeFile(this.headPath, '',{flag: 'wx'}); // wx: open for writing, fails if already exist
            await fs.writeFile(this.indexPath, JSON.stringify([]), {flag: 'wx'});
        } catch (error) {
                console.log('Already initialised the .zarvis folder')
        }
    }
    hashObject(content) {
        return crypto.createHash('sha1'),update(content, 'utf-8').digest('hex');
    }
    async add(fileToBeAdded) {
        const fileData = await fs.readFile(fileToBeAdded, { encoding: 'utf-8'}); // content of file
        const fileHash = this.hashObject(fileData); //sha-1 hash of file
        const newFileHashObjectPath = path.join(this.objectsPath, fileHash); // path for new file in objects
        await fs.writeFile(newFileHashObjectPath, fileData); // writing new file
        await this.updateStagingArea(fileToBeAdded,fileHash)
        console.log(`Added ${fileToBeAdded}`);
    }
    async updateStagingArea(filePath, fileHash) {
        const index = JSON.parse(await fs.readFile(this.indexPath, { encoding: 'utf-8'})); // read index file and create the object outof json string
        index.push({ path : filePath, hash: fileHash});
        await fs.writeFile(this.indexPath, JSON.stringify(index)); // write back the index file after updating it

    }
    async commit(message) {
        const index = JSON.parse(await fs.readFile(this.indexPath, { encoding: 'utf-8'})); // raed file and parse the json string and make index object
        const parentCommit = await this.getCurrentHead();
        const commitData = {
            timeStamp: new Date().toISOString(),
            message,
            files: index,
            parent: parentCommit
        };
        // making hash out-of commit object

        const commitHash = this.hashObject(JSON.stringify(commitData));
        const commitPath = path.join(this.objectsPath, commitHash);
        await fs.writeFile(commitPath,JSON.stringify(commitData));
        // change head
        await fs.writeFile(this.indexPath, commitHash);
        await fs.writeFile(this.indexPath,JSON.stringify([]));//clear the staging area after commiting successfully
        console.log(`Successfully created: ${commitHash}`);
    }
    async getCurrentHead() {
        try {
            return await fs.readFile(this.headPath, { encoding: 'utf-8'});
        } catch(error) {
            return null;
        }
    }

    async log() {
        let currentCommitHash = await this.getCurrentHead();
        while(currentcommitHash) { // iterative code to print previous all commit
            const commitData = JSON.parse(await fs.readFile(path.join(this.objectsPath, currentCommitHash),{encoding: 'utf-8'}));

            console.log(`commit: ${currentCommitHash}   Date: ${commitData.timeStamp}  ${commitData.message}`);
            cuttentCommitHash = commitData.parent;
        }
    }

    async showCommitDiff(commitHash) {
        
        const commitData = JSON.parse(await this.getCommitData(commitHash));
        if(!commitData) {
            console.log("commit not found");
            return;
        }
        console.log("Changes in the last commit: ");
        //reading all the files from the index that was commited in commit object
        for(const file of commitData.files) {
            console.log(`File: ${file.path}`);
            const fileContent = await this.getFileContent(file.hash);
            console.log(fileContent);
            //get parent commit object
            if(commitData.parent) {
                const parentCommitData = JSON.parse(await this.getCommitData(commitData.parent));
                const getParentFileContent = await this.getParentFileContent(parentCommitData, file.path);
                if(getParentFileContent != undefined) {
                    console.log(`Changes in ${file.path} are:`);
                    const diff = diffLines(getParentFileContent,fileContent);
                    diff.forEach(part => {
                        if(part.added) {
                            process.stdout.write(chalk.green(part.value));
                        }else if(part.removed) {
                            process.stdout.write(chalk.red(part.value));
                        }else{
                            process.stdout.write(chalk.blue(part.value));
                        }
                    });
                    console.log(); // new line
                } else {
                    console.log("new file was added")
                }

            } else {
                console.log("First commit");
            }

        }
    }

    async getParentFileContent(parentCommitData, filePath) {
        const parentFile = parentCommitData.files.find(file => file.path === filePath);
        if(parentFile) {
                    //get the file content from the parent commit and return the content
                    return await this.getFileContent(parentFile.hash);
                }
    }

    async getCommitData(commitHash) {
        const commitPath = path.join(this.objectsPath, commitHash);
        try {
            return await fs.readFile(commitPath, { encoding: 'utf-8'});
        } catch(error) {
            console.log("Failed to read the commit data" , error);
            return null;
        }
    }

    //helper function to get the data from file
    async getFileContent(fileHash) {
        const objectPath = path.join(this.objectsPath, fileHash);
        return fs.readFile(objectPath, {encoding: 'utf-8'});
    }
}

program.command('init').action(async () => {
    const zarvis = new Zarvis();
})
program.command('add <file>').action(async (file) => {
    const zarvis = new Zarvis();
    await zarvis.add(file);
})
program.command('commit <message>').action(async (message) => {
    const zarvis = new Zarvis();
    await zarvis.commit(message);
})
program.command('log').action(async () => {
    const zarvis = new Zarvis();
    await zarvis.log();
})
program.command('show <commitHash>').action(async (commitHash) => {
    const zarvis = new Zarvis();
    await zarvis.showCommitDiff(commitHash);
})

program.parse(process.argv);

