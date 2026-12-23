# GitHub Actions to AWS: Complete CI/CD Hands-on Lab

**Project:** Full-stack Hello Docker  
**Backend:** Express + Prisma on Bun (`api/`)  
**Frontend:** React + Vite, built with Bun and served by nginx (`web/`)  
**Database:** PostgreSQL  
**Deployment:** GitHub Actions → Amazon ECR → Amazon EC2  
**Remote execution:** AWS Systems Manager (SSM)  
**Artifact storage:** GitHub Actions Artifacts and Amazon S3

---

## Table of Contents

0. [Key Terms](#0-key-terms)
1. [Lab Overview](#1-lab-overview)
2. [Architecture and Deployment Flow](#2-architecture-and-deployment-flow)
3. [Prerequisites](#3-prerequisites)
4. [Prepare the Repository](#4-prepare-the-repository)
5. [GitHub Actions Fundamentals](#5-github-actions-fundamentals)
6. [Events and Workflow Filtering](#6-events-and-workflow-filtering)
7. [Jobs, Dependencies, Conditions and Outputs](#7-jobs-dependencies-conditions-and-outputs)
8. [Caching Dependencies](#8-caching-dependencies)
9. [Uploading and Downloading Artifacts](#9-uploading-and-downloading-artifacts)
10. [Environment Variables and Secrets](#10-environment-variables-and-secrets)
11. [Permissions and Workflow Security](#11-permissions-and-workflow-security)
12. [GitHub Environments and Deployment Approval](#12-github-environments-and-deployment-approval)
13. [Prepare AWS Infrastructure](#13-prepare-aws-infrastructure)
14. [Configure GitHub OIDC Authentication](#14-configure-github-oidc-authentication)
15. [Verify the ECR Repositories](#15-verify-the-ecr-repositories)
16. [Prepare EC2 for Deployment](#16-prepare-ec2-for-deployment)
17. [Build and Push Docker Images to ECR](#17-build-and-push-docker-images-to-ecr)
18. [Upload Deployment Artifacts to S3](#18-upload-deployment-artifacts-to-s3)
19. [Deploy to EC2 Using SSM](#19-deploy-to-ec2-using-ssm)
20. [The Complete CI/CD Workflow](#20-the-complete-cicd-workflow)
21. [Health Checks and Rollback](#21-health-checks-and-rollback)
22. [Docker Build Caching](#22-docker-build-caching)
23. [Monitoring with CloudWatch](#23-monitoring-with-cloudwatch)
24. [Troubleshooting Exercises](#24-troubleshooting-exercises)
25. [Additional GitHub Actions Concepts](#25-additional-github-actions-concepts)
26. [Final Lab Checklist](#26-final-lab-checklist)

---

# 0. Key Terms

Read these definitions first. Every term below is used later in the lab.

## 0.1 CI/CD and GitHub Actions

| Term | Meaning |
|---|---|
| **CI** (Continuous Integration) | Automatically building and checking the code on every push or pull request |
| **CD** (Continuous Deployment) | Automatically releasing code that passed CI to a server |
| **Pipeline** | The full chain of automated stages, from push to deployed application |
| **Workflow** | A YAML file in `.github/workflows/` that describes an automation |
| **Event / trigger** | What starts a workflow: `push`, `pull_request`, a button click, another workflow finishing, and so on |
| **Job** | A group of steps that runs on one machine. Jobs run in parallel unless linked with `needs` |
| **Step** | One command (`run:`) or one ready-made action (`uses:`) inside a job |
| **Runner** | The temporary virtual machine GitHub starts to run a job. It's deleted afterwards |
| **Action** | A reusable step someone already wrote, such as `actions/checkout`, which downloads your code |
| **Context / expression** | `${{ ... }}` values that GitHub fills in, such as `${{ github.sha }}` |
| **Output** | A value a step or job hands to a later step or job |
| **Cache** | Saved files, such as downloaded packages, reused by later runs to save time |
| **Artifact** | A file a workflow run saves, such as a report or manifest, for download or for use by another job |
| **Variable** (`vars.X`) | A non-secret setting stored in GitHub, such as the AWS region |
| **Secret** (`secrets.X`) | A sensitive value stored encrypted in GitHub. It's hidden in logs |
| **`GITHUB_TOKEN`** | A temporary token GitHub gives every job. Its power is set with `permissions:` |
| **Environment** | A named deployment target in GitHub, such as `production`, that can require approval |
| **`workflow_run`** | A trigger meaning "start this workflow when another workflow finishes" |
| **`workflow_dispatch`** | A trigger that adds a **Run workflow** button in the Actions tab |
| **Concurrency** | A rule that stops two runs of the same group from overlapping |

## 0.2 Docker

| Term | Meaning |
|---|---|
| **Image** | A packaged application with everything it needs to run |
| **Container** | A running copy of an image |
| **Dockerfile** | The recipe used to build an image |
| **Build context** | The folder sent to Docker when building, such as `./api` |
| **Registry** | Storage for images, like GitHub but for images |
| **Tag** | The version label on an image. We use the **commit SHA**, so every image matches one exact commit |
| **Volume** | Storage that survives when a container is replaced. The database keeps its data here |
| **Docker network** | A private network where containers find each other by name (`api`, `db`) |
| **Layer cache** | Docker reusing unchanged build steps so rebuilds are faster |

## 0.3 AWS

| Term | Meaning |
|---|---|
| **Region** | The AWS data center location, such as `eu-west-1`. Use the same one for everything |
| **Account ID** | Your 12-digit AWS account number |
| **IAM** | AWS's service for users, roles and permissions |
| **IAM policy** | A JSON document listing what actions are allowed on which resources |
| **IAM role** | A set of permissions that someone or something can temporarily take on ("assume") |
| **Trust policy** | The part of a role that says **who** may assume it |
| **ARN** | Amazon Resource Name, the full ID of an AWS resource, such as `arn:aws:iam::123456789012:role/MyRole` |
| **OIDC** (OpenID Connect) | Lets GitHub log in to AWS **without storing keys**. GitHub proves which repository and branch is asking, and AWS gives short-lived credentials |
| **ECR** (Elastic Container Registry) | AWS's private image registry |
| **S3** (Simple Storage Service) | AWS file storage. We keep release manifests here |
| **EC2** (Elastic Compute Cloud) | A virtual server. Our containers run here |
| **Instance profile** | How an IAM role is attached to an EC2 instance |
| **Security group** | The EC2 firewall: which ports are open to whom |
| **SSM** (Systems Manager) | Lets us run commands on EC2 **without SSH**. GitHub uses it to run the deploy script |
| **Managed node** | An EC2 instance that SSM can control |
| **CloudWatch** | AWS monitoring: logs, metrics and alarms |

## 0.4 The application

| Term | Meaning |
|---|---|
| **Bun** | The JavaScript/TypeScript runtime and package manager both apps use |
| **Prisma** | The tool the API uses to talk to the database |
| **Migration** | A versioned change to the database structure. The API applies pending migrations when it starts |
| **Health check** | A URL (`/api/health`) that answers `ok` only if the API **and** the database work |
| **Release manifest** | A small JSON file recording which commit and images make up a release |
| **Rollback** | Going back to the last version that worked |

---

# 1. Lab Overview

## 1.1 Objective

In this lab you learn to automate building, testing, packaging, publishing and deploying a full-stack application with GitHub Actions and AWS.

The application is already written. We focus only on **automating how it is delivered**.

By the end of the lab, you should understand how to:

- Create and configure GitHub Actions workflows.
- Configure event triggers and filtering.
- Organize workflows into jobs and steps, and pass information between jobs.
- Cache dependencies to make workflows faster.
- Upload and download workflow artifacts.
- Configure variables, secrets and least-privilege permissions.
- Authenticate GitHub Actions to AWS using OIDC.
- Build and push Docker images to Amazon ECR.
- Upload release manifests to Amazon S3.
- Deploy containers to EC2 using SSM.
- Verify deployments, roll back failures and collect logs with CloudWatch.

## 1.2 What we will deploy

| Component | Folder | Technology | Docker image |
|---|---|---|---|
| Frontend | `web/` | React + Vite (Bun), served by nginx on port 80 | `hello-docker-web` |
| Backend | `api/` | Express + Prisma on Bun, port 3000 | `hello-docker-api` |
| Database | (none) | PostgreSQL 18, official image | `postgres:18-alpine` |

How they talk to each other:

- The browser only talks to **web** (nginx).
- nginx forwards every `/api/...` request to the container named **`api`** on port 3000.
- The API connects to the container named **`db`** using `DATABASE_URL`.

The database is **not** packaged inside our images. It runs as its own container, with its data in a Docker volume, so replacing `api` or `web` never deletes data.

---

# 2. Architecture and Deployment Flow

## 2.1 Architecture

```text
                         DEVELOPER
                            |
                       git push / PR
                            |
                            v
                   GITHUB REPOSITORY
                            |
                            v
              CI WORKFLOW (.github/workflows/ci.yaml)
                 install → type-check → build
                            |
                   CI passed on main?
                            |
                            v
          DEPLOY WORKFLOW (.github/workflows/deploy.yaml)
                            |
                    AUTHENTICATE TO AWS
                         USING OIDC
                            |
               +------------+------------+
               |                         |
               v                         v
          API IMAGE                 WEB IMAGE
               |                         |
               +------------+------------+
                            |
                            v
                       AMAZON ECR
                    (image registry)
                            |
                            v
                       AMAZON S3
                   (release manifest)
                            |
                            v
                  AWS SYSTEMS MANAGER
                         (SSM)
                            |
                            v
                       AMAZON EC2
                            |
               +------------+------------+
               |            |            |
               v            v            v
              WEB   --->   API   --->   DB
           container    container    container
                            |
                            v
                       CLOUDWATCH
                         (logs)
```

## 2.2 Deployment stages

1. A developer pushes code or opens a pull request.
2. The **CI** workflow checks out the code.
3. Bun dependencies are restored from the cache where possible.
4. The API is type-checked and the frontend is built.
5. If CI passed on `main`, the **Deploy** workflow starts.
6. Deploy authenticates to AWS through OIDC.
7. The API and web images are built and pushed to ECR.
8. A release manifest is uploaded to S3 and saved as a GitHub artifact.
9. After approval for the `production` environment, Deploy calls SSM.
10. EC2 pulls the new images from ECR.
11. EC2 replaces the `api` and `web` containers. The `db` container keeps running.
12. The API applies any database migrations when it starts.
13. The workflow checks `/api/health`.
14. Container logs flow to CloudWatch.

---

# 3. Prerequisites

## 3.1 Local requirements

You need:

- Git
- Docker (with Docker Compose)
- Bun
- AWS CLI v2
- A GitHub account
- An AWS account

**Step 1.** Install any tool you don't have:
- Bun: `curl -fsSL https://bun.sh/install | bash`
- AWS CLI: follow https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html

**Step 2.** Check that every tool is installed:

```bash
git --version
docker --version
docker compose version
bun --version
aws --version
```

**Step 3.** Create AWS access keys for **your own** user, which you'll use only for local setup commands:
1. In the AWS Console, open **IAM → Users →** your user **→ Security credentials**.
2. Under **Access keys**, click **Create access key** and choose **Command Line Interface (CLI)**.
3. Copy the **Access key ID** and the **Secret access key**.

**Step 4.** Configure the AWS CLI:

```bash
aws configure
# AWS Access Key ID:      <paste>
# AWS Secret Access Key:  <paste>
# Default region name:    eu-west-1
# Default output format:  json
```

**Step 5.** Check that the CLI can reach your account:

```bash
aws sts get-caller-identity
```

You should see your account ID and user ARN.

> These keys are only for **your laptop**. GitHub Actions will **not** use keys: it uses OIDC (section 14).

## 3.2 GitHub repository

**Step 1.** On GitHub, click **+ → New repository**, name it `hello-docker`, and click **Create repository**.

**Step 2.** Push the project:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<OWNER>/hello-docker.git
git push -u origin main
```

The project structure:

```text
hello-docker/
├── api/
│   ├── Dockerfile
│   ├── package.json
│   ├── bun.lock
│   ├── prisma/            schema.prisma + migrations/
│   └── src/
├── web/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── bun.lock
│   └── src/
├── .github/workflows/
├── compose.yaml
└── LEARNING_GUIDE.md
```

`api/` and `web/` each have their own Dockerfile, so each is built as a separate image.

## 3.3 Verify Docker locally

**Step 1.** Build both images:

```bash
docker build -t hello-docker-api:local ./api
docker build -t hello-docker-web:local ./web
```

**Step 2.** List them:

```bash
docker images | grep hello-docker
```

**Step 3.** Start the whole application (db, api and web):

```bash
docker compose up -d --build
```

**Step 4.** Check that it works:

```bash
curl http://localhost:8080/api/health
# {"status":"ok","service":"api","database":"ok"}

curl -X POST http://localhost:8080/api/messages \
  -H "content-type: application/json" -d '{"text":"hello"}'

curl http://localhost:8080/api/messages
```

**Step 5.** Open http://localhost:8080 in a browser.

Confirm that:

- The frontend loads.
- The frontend can reach the backend.
- The health check reports the database as `ok`.
- A message you POST comes back from the database.

**Step 6.** Stop the application:

```bash
docker compose down
```

Don't go further until the application works locally.

---

# 4. Prepare the Repository

## 4.1 Create the workflow directory

**Step 1.** From the repository root, run:

```bash
mkdir -p .github/workflows
```

GitHub automatically runs any workflow file inside this folder. By the end of the lab it will contain:

```text
.github/workflows/
├── ci.yaml        checks every push and pull request
└── deploy.yaml    deploys after CI passes on main
```

## 4.2 The workflow file extension

GitHub accepts both `.yml` and `.yaml`. This lab uses `.yaml`.

---

# 5. GitHub Actions Fundamentals

## 5.1 Your first workflow

**Step 1.** Create `.github/workflows/first-workflow.yaml`:

```yaml
name: My First GitHub Actions Workflow

on:
  push:
    branches:
      - main

jobs:
  hello:
    name: Hello Job
    runs-on: ubuntu-latest

    steps:
      - name: Print a message
        run: echo "Hello GitHub Actions!"

      - name: Show current directory
        run: pwd

      - name: Show files
        run: ls -lah
```

**Step 2.** Commit and push:

```bash
git add .github/workflows/first-workflow.yaml
git commit -m "Add first GitHub Actions workflow"
git push origin main
```

**Step 3.** On GitHub, open the repository's **Actions** tab.

**Step 4.** Click **My First GitHub Actions Workflow**, then the latest run, then **Hello Job**.

**Step 5.** Expand each step and read its log.

Notice that **Show files** lists almost nothing, because we never downloaded the code. Section 5.5 fixes that.

## 5.2 Workflow anatomy

| Key | Meaning |
|---|---|
| `name` | Workflow name shown in the Actions tab |
| `on` | Events that trigger the workflow |
| `jobs` | The list of jobs |
| Job ID (`hello`) | Unique name for a job inside the file |
| `runs-on` | The runner the job uses |
| `steps` | Ordered steps inside a job |
| `uses` | Runs an existing action |
| `run` | Runs shell commands |
| `with` | Passes inputs to an action |
| `env` | Sets environment variables |
| `needs` | Makes a job wait for other jobs |
| `if` | Runs a job or step only when a condition is true |
| `outputs` | Exposes values to other jobs |

## 5.3 `uses` and `run`

Run an existing action:

```yaml
- name: Checkout repository
  uses: actions/checkout@v7
```

Run a shell command:

```yaml
- name: Show current directory
  run: pwd
```

Pass inputs to an action:

```yaml
- name: Checkout repository
  uses: actions/checkout@v7
  with:
    fetch-depth: 1
```

Run several commands in one step:

```yaml
- name: Build web
  run: |
    echo "Installing dependencies"
    bun install
    echo "Building application"
    bun run build
```

Remember:

- `uses` runs an action.
- `run` runs commands in the runner's shell.
- `with` gives inputs to an action.

## 5.4 Runners

```yaml
runs-on: ubuntu-latest
```

This job runs on a GitHub-hosted Ubuntu machine. Other options:

```yaml
runs-on: windows-latest
runs-on: macos-latest
runs-on: self-hosted      # a machine you run yourself
```

This lab uses `ubuntu-latest` everywhere.

## 5.5 Check out the repository

A runner starts empty. To get your code onto it:

```yaml
- name: Checkout repository
  uses: actions/checkout@v7
```

**Step 1.** Add this step as the **first** step of `first-workflow.yaml`.

**Step 2.** Push, and look at **Show files** again. Your project's files are now listed.

## 5.6 Set up Bun

```yaml
- name: Setup Bun
  uses: oven-sh/setup-bun@v2
  with:
    bun-version: "1"
```

This makes the `bun` command available to later steps. Pin a version so builds are reproducible.

## 5.7 Run the api and web checks

**Step 1.** Replace the steps in `first-workflow.yaml` with:

```yaml
    steps:
      - name: Checkout
        uses: actions/checkout@v7

      - name: Setup Bun
        uses: oven-sh/setup-bun@v2
        with:
          bun-version: "1"

      - name: Install api dependencies
        working-directory: api
        run: bun install --frozen-lockfile

      - name: Check api (generate Prisma client + type-check)
        working-directory: api
        env:
          DATABASE_URL: postgresql://placeholder@localhost/placeholder
        run: bun run build

      - name: Install web dependencies
        working-directory: web
        run: bun install --frozen-lockfile

      - name: Build web
        working-directory: web
        run: bun --bun run build
```

**Step 2.** Push and confirm that every step is green.

Notes:

- `working-directory` runs a step inside a folder.
- `--frozen-lockfile` installs exactly the versions in `bun.lock`, and fails if the lockfile is out of date.
- The API's `build` script runs `prisma generate`, which needs a `DATABASE_URL` but never connects to it, so a placeholder works.
- If you later add tests, add a step that runs `bun test`.

---

# 6. Events and Workflow Filtering

Events decide **when** a workflow runs.

## 6.1 Push event

```yaml
on:
  push:
    branches:
      - main
```

Runs when commits are pushed to `main`.

## 6.2 Pull request event

```yaml
on:
  pull_request:
    branches:
      - main
```

Runs for pull requests targeting `main`, so changes are checked **before** they are merged.

## 6.3 Multiple events

```yaml
on:
  push:
    branches:
      - main

  pull_request:
    branches:
      - main

  workflow_dispatch:
```

This runs on pushes to `main`, on pull requests to `main`, and from a **Run workflow** button.

## 6.4 Branch filtering

```yaml
on:
  push:
    branches:
      - main
      - "feature/**"
      - "release/**"
```

Only matching branches trigger the workflow.

## 6.5 Excluding branches

```yaml
on:
  push:
    branches:
      - main
      - "release/**"
      - "!release/experimental/**"
```

A pattern starting with `!` excludes matching branches. Don't use `branches` and `branches-ignore` on the same event.

## 6.6 Path filtering

To stop documentation changes from running the pipeline:

```yaml
on:
  push:
    branches:
      - main
    paths:
      - "api/**"
      - "web/**"
      - ".github/workflows/**"
      - "compose.yaml"
```

The workflow runs only when a matching file changes.

> Be careful with path filters on **required** pull request checks. A workflow that is skipped leaves its check "pending", which can block the merge.

## 6.7 Tag filtering

For release workflows:

```yaml
on:
  push:
    tags:
      - "v*"
```

**Step 1.** Create a tag and push it:

```bash
git tag v1.0.0
git push origin v1.0.0
```

**Step 2.** Check the **Actions** tab. The workflow ran for the tag.

## 6.8 Manual execution with inputs

```yaml
on:
  workflow_dispatch:
    inputs:
      environment:
        description: Target environment
        required: true
        type: choice
        options:
          - staging
          - production
      version:
        description: Image tag
        required: true
        type: string
```

Read the inputs:

```yaml
- name: Show inputs
  run: |
    echo "Environment: ${{ inputs.environment }}"
    echo "Version: ${{ inputs.version }}"
```

**Step 1.** Add this trigger and step to a workflow and push it.

**Step 2.** Open **Actions →** the workflow **→ Run workflow**. Pick the values, then click **Run workflow**.

**Step 3.** Open the run and check that it printed the values you picked.

## 6.9 Run a workflow after another one: `workflow_run`

```yaml
on:
  workflow_run:
    workflows: [CI]          # the `name:` of the other workflow
    types: [completed]
    branches: [main]
```

This starts the workflow **after** the workflow named `CI` finishes on `main`. Our deploy workflow (section 20) uses it, so deployment always happens **after** CI.

Important:

- `completed` fires whether CI **passed or failed**. Always check `github.event.workflow_run.conclusion == 'success'`.
- A `workflow_run` workflow only triggers once its file is on the **default branch** (`main`).

### Practice exercise

**Step 1.** Create a workflow that runs checks on pull requests to `main`.

**Step 2.** Make it also run on pushes to `main`.

**Step 3.** Add a second workflow that runs only after the first one passes on `main`, using `workflow_run`.

**Step 4.** Give the second workflow a **Run workflow** button as well.

---

# 7. Jobs, Dependencies, Conditions and Outputs

## 7.1 Multiple jobs

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Testing application"

  build:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Building application"
```

By default, jobs run **in parallel**, each on its own fresh machine.

## 7.2 Job dependencies with `needs`

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Testing application"

  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: echo "Building application"
```

`build` waits for `test`, and doesn't run if `test` fails.

## 7.3 Conditional execution

```yaml
- name: Deploy application
  if: github.ref == 'refs/heads/main'
  run: echo "Deploying production"
```

Other useful conditions:

```yaml
if: success()   # all earlier steps passed (the default)
if: failure()   # an earlier step failed
if: always()    # run no matter what
```

`always()` is for reporting and cleanup. **Never** use it to force a deployment after a failure.

## 7.4 GitHub contexts

```yaml
${{ github.sha }}          # the commit ID
${{ github.ref }}          # e.g. refs/heads/main
${{ github.actor }}        # who triggered the run
${{ github.repository }}   # OWNER/hello-docker
${{ github.event_name }}   # push, pull_request, workflow_run, ...
${{ runner.os }}           # Linux
```

```yaml
- name: Display commit
  run: echo "Commit: ${{ github.sha }}"
```

`github.sha` is what we use to tag Docker images.

In a `workflow_run` workflow, the commit CI tested is `${{ github.event.workflow_run.head_sha }}`.

## 7.5 Step and job outputs

```yaml
jobs:
  prepare:
    runs-on: ubuntu-latest
    outputs:
      image_tag: ${{ steps.release.outputs.image_tag }}
    steps:
      - name: Generate tag
        id: release
        run: echo "image_tag=${GITHUB_SHA}" >> "$GITHUB_OUTPUT"

  build:
    needs: prepare
    runs-on: ubuntu-latest
    steps:
      - name: Show tag
        run: echo "${{ needs.prepare.outputs.image_tag }}"
```

How a value travels:

1. The step gets an `id` (`release`).
2. The step writes `name=value` to `$GITHUB_OUTPUT`.
3. The job lists it under `outputs`.
4. A job that `needs` it reads `needs.prepare.outputs.image_tag`.

## 7.6 Job environment variables

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    env:
      APP_ENV: testing
    steps:
      - name: Display environment
        run: echo "$APP_ENV"
```

---

# 8. Caching Dependencies

## 8.1 Why cache?

Without a cache, every run downloads every package again:

```text
Workflow starts → download all dependencies → build → finish
```

With a cache:

```text
Workflow starts → restore cache → download only what changed → build → finish
```

## 8.2 Cache Bun dependencies

**Step 1.** Add this step after **Setup Bun** and before the install steps:

```yaml
- name: Cache Bun dependencies
  uses: actions/cache@v6
  with:
    path: ~/.bun/install/cache
    key: bun-${{ runner.os }}-${{ hashFiles('api/bun.lock', 'web/bun.lock') }}
    restore-keys: |
      bun-${{ runner.os }}-
```

**Step 2.** Keep the install steps as they are:

```yaml
- name: Install api dependencies
  working-directory: api
  run: bun install --frozen-lockfile

- name: Install web dependencies
  working-directory: web
  run: bun install --frozen-lockfile
```

`~/.bun/install/cache` is where Bun stores downloaded packages on Linux.

## 8.3 The cache key

```yaml
key: bun-${{ runner.os }}-${{ hashFiles('api/bun.lock', 'web/bun.lock') }}
```

The key is made of:

- `bun`: a name for this cache.
- `runner.os`: the operating system.
- A hash of both lockfiles.

When a lockfile changes, the key changes, so a new cache is saved. `restore-keys` lets a run start from the most recent older cache instead of from nothing.

## 8.4 Practice cache hits and misses

**Step 1.** Run the workflow for the first time. **Cache Bun dependencies** reports a cache miss ("Cache not found").

**Step 2.** Change one line in `api/src/index.ts` and push.

**Step 3.** Open the run. It now shows a cache hit ("Cache restored"), and the install is faster.

**Step 4.** Add a dependency:

```bash
cd api && bun add zod && cd ..
git add api/package.json api/bun.lock && git commit -m "Add zod" && git push
```

**Step 5.** Open the run. It uses a new cache key.

**Remember:** a cache only makes builds faster. The build must still pass when no cache exists.

---

# 9. Uploading and Downloading Artifacts

An artifact is a file a workflow produces that you want to keep, or to pass to another job.

Examples: test reports, build output, release manifests, release packages.

## 9.1 Create a release manifest

The manifest records what a release contains:

```json
{
  "application": "hello-docker",
  "commit": "COMMIT_SHA",
  "environment": "production"
}
```

To create it inside a workflow:

```yaml
- name: Create manifest
  run: |
    mkdir -p release
    cat > release/manifest.json <<EOF
    {
      "application": "hello-docker",
      "commit": "${GITHUB_SHA}",
      "environment": "production"
    }
    EOF
```

## 9.2 Upload the artifact

```yaml
- name: Upload release artifact
  uses: actions/upload-artifact@v7
  with:
    name: release-manifest
    path: release/manifest.json
    retention-days: 7
```

**Step 1.** Add both steps to a workflow and push.

**Step 2.** Open the finished run and scroll to the **Artifacts** section at the bottom.

**Step 3.** Click **release-manifest** to download it, then open the JSON file.

## 9.3 Download an artifact in another job

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Create artifact
        run: |
          mkdir -p release
          echo "Hello artifact" > release/info.txt

      - name: Upload artifact
        uses: actions/upload-artifact@v7
        with:
          name: release-package
          path: release/

  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - name: Download artifact
        uses: actions/download-artifact@v8
        with:
          name: release-package
          path: downloaded/

      - name: Inspect artifact
        run: ls -lah downloaded/
```

Each job runs on a new machine, so files don't carry over from one job to the next. An artifact is how a file moves from one job to another.

## 9.4 Cache versus artifact

| Cache | Artifact |
|---|---|
| Makes later workflow runs faster | Keeps a workflow run's output |
| Found by a cache key | Found by an artifact name |
| Used for dependencies | Used for reports and packages |
| Can be deleted at any time | Kept for the retention period you set |
| Not a reliable release record | Can serve as a release record |

---

# 10. Environment Variables and Secrets

## 10.1 Workflow-level variables

```yaml
env:
  APP_NAME: hello-docker
  APP_ENV: production
```

## 10.2 Job-level variables

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    env:
      APP_ENV: testing
```

## 10.3 Step-level variables

```yaml
- name: Check api
  env:
    DATABASE_URL: postgresql://placeholder@localhost/placeholder
  run: bun run build
```

A variable defined at a narrower level (step) overrides the same name at a wider level (job or workflow).

## 10.4 Repository variables

**Step 1.** On GitHub, open **Settings → Secrets and variables → Actions**.

**Step 2.** Click the **Variables** tab, then **New repository variable**.

**Step 3.** Add the variables below. You'll get each value later in the lab, so come back here as you create them.

| Name | Example value | Where it comes from |
|---|---|---|
| `AWS_REGION` | `eu-west-1` | Your chosen region |
| `AWS_ACCOUNT_ID` | `123456789012` | `aws sts get-caller-identity` |
| `AWS_BUILD_ROLE_ARN` | `arn:aws:iam::123456789012:role/GitHubHelloDockerBuildRole` | Section 14.2 |
| `AWS_DEPLOY_ROLE_ARN` | `arn:aws:iam::123456789012:role/GitHubHelloDockerDeployRole` | Section 14.4 |
| `ECR_API_REPOSITORY` | `hello-docker-api` | Section 13.1 |
| `ECR_WEB_REPOSITORY` | `hello-docker-web` | Section 13.1 |
| `S3_BUCKET` | `hello-docker-releases-abc123` | Section 13.2 |
| `EC2_INSTANCE_ID` | `i-0abc123def4567890` | Section 16.1 |
| `APP_URL` | `http://3.250.10.20` | Section 16.1 |

To read a variable in a workflow:

```yaml
env:
  AWS_REGION: ${{ vars.AWS_REGION }}
```

## 10.5 Secrets

Sensitive values belong in **Secrets**, which are encrypted and hidden in logs.

**Step 1.** Open **Settings → Secrets and variables → Actions → Secrets**.

**Step 2.** Click **New repository secret**, then enter a name and a value.

To read a secret:

```yaml
env:
  SOME_API_KEY: ${{ secrets.SOME_API_KEY }}
```

Rules:

- Never print a secret.
- Never copy a secret into a Docker image.
- This lab needs **no AWS key secrets**, because OIDC replaces them.
- The production database password lives **only on the EC2 server** (section 16.5), not in GitHub or in an image.

---

# 11. Permissions and Workflow Security

## 11.1 `GITHUB_TOKEN`

GitHub gives every job a temporary token. You choose what it may do:

```yaml
permissions:
  contents: read
```

| Permission | What it allows |
|---|---|
| `contents: read` | Read the repository |
| `contents: write` | Push to the repository |
| `pull-requests: write` | Comment on or change pull requests |
| `packages: write` | Publish GitHub packages |
| `id-token: write` | Request an OIDC token, which is needed to log in to AWS |

## 11.2 Start from no permissions

Set this at the top of the workflow:

```yaml
permissions: {}
```

Then give each job only what it needs:

```yaml
test:
  permissions:
    contents: read

deploy:
  permissions:
    contents: read
    id-token: write
```

The test job never talks to AWS, so it doesn't get `id-token: write`.

## 11.3 Why `id-token: write` matters

It lets the job ask GitHub for an OIDC token. AWS reads that token and decides whether the job may assume a role.

The permission alone grants **nothing** in AWS. The IAM role's trust policy decides that.

## 11.4 Pin actions

This guide uses version tags, such as `actions/checkout@v7`, so it's easy to read.

In production, pin third-party actions to a full commit SHA, which can't be changed:

```yaml
uses: actions/checkout@<full-40-character-commit-sha>  # v7.0.1
```

Also review who maintains an action before using it.

## 11.5 Untrusted pull requests

- Never expose deployment credentials to code from forks.
- Don't use `pull_request_target` to run code from a fork's pull request. Since v7, `actions/checkout` refuses to do this by default.
- Our deploy workflow runs **only** for pushes to `main`, never for pull requests.

## 11.6 Avoid command injection

Never put untrusted text, such as a pull request title, directly into a `run:` command:

```yaml
# Dangerous
run: echo "${{ github.event.pull_request.title }}"

# Safe: pass it through an environment variable and quote it
env:
  TITLE: ${{ github.event.pull_request.title }}
run: echo "$TITLE"
```

## 11.7 Concurrency

For CI, a newer push makes the older run useless, so cancel it:

```yaml
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
```

For deployments, never stop a deploy halfway through:

```yaml
concurrency:
  group: production-deployment
  cancel-in-progress: false
```

---

# 12. GitHub Environments and Deployment Approval

## 12.1 Create the environments

**Step 1.** On GitHub, open **Settings → Environments**.

**Step 2.** Click **New environment**, type `production`, and click **Configure environment**.

**Step 3.** Tick **Required reviewers** and add yourself.

**Step 4.** Under **Deployment branches and tags**, choose **Selected branches and tags**, click **Add deployment branch or tag rule**, and enter `main`.

**Step 5.** Click **Save protection rules**.

**Step 6.** Optionally, repeat steps 2–5 for an environment called `staging`, without required reviewers.

## 12.2 Use an environment in a job

```yaml
deploy:
  runs-on: ubuntu-latest
  environment: production
  steps:
    - run: echo "Deploying production"
```

When this job starts, it pauses with **Waiting for review**. A reviewer must click **Review deployments → Approve and deploy** before it runs.

Each environment can also have its own variables and secrets: open **Settings → Environments → production → Environment variables**.

## 12.3 Why use environments?

They keep these things separate for each target:

- Configuration (staging versus production).
- Who is allowed to deploy.
- The approval process.

> Using an environment changes the OIDC identity of the job, to `environment:production`. Section 14.4 accounts for this.

---

# 13. Prepare AWS Infrastructure

We'll create:

| AWS resource | Purpose |
|---|---|
| IAM OIDC provider | Lets AWS trust GitHub |
| IAM build role | Push images to ECR and upload manifests to S3 |
| IAM deployment role | Send the deploy command through SSM |
| EC2 instance role | Pull images from ECR, accept SSM commands and write CloudWatch logs |
| ECR repositories | Store the `api` and `web` images |
| S3 bucket | Store release manifests |
| EC2 instance | Run the db, api and web containers |
| Systems Manager | Run the deploy script remotely |
| CloudWatch | Collect logs and metrics |

**Step 1.** In the AWS Console, use the region menu (top right) to pick **one region**, such as **Europe (Ireland) eu-west-1**. Use it for **everything** in this lab.

**Step 2.** In your terminal, save the values you'll reuse:

```bash
export AWS_REGION=eu-west-1
export AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo "$AWS_ACCOUNT_ID"
```

**Step 3.** Open a text file to collect values as you go: the role ARNs, bucket name, instance ID and public IP address. You'll paste them into GitHub variables (section 10.4).

## 13.1 Create the ECR repositories

**Option A: AWS Console**

**Step 1.** Open **Amazon ECR → Private registry → Repositories**.

**Step 2.** Click **Create repository**.

**Step 3.** Repository name: `hello-docker-api`. Leave the other settings as default and click **Create**.

**Step 4.** Repeat steps 2–3 with the name `hello-docker-web`.

**Option B: AWS CLI**

```bash
aws ecr create-repository --repository-name hello-docker-api --region "$AWS_REGION"
aws ecr create-repository --repository-name hello-docker-web --region "$AWS_REGION"
```

**Check:** both repositories appear in the list.

## 13.2 Create the S3 bucket

**Option A: AWS Console**

**Step 1.** Open **Amazon S3 → Buckets → Create bucket**.

**Step 2.** Bucket name: `hello-docker-releases-<something-unique>`, such as your name and a number. Bucket names must be unique across all of AWS.

**Step 3.** Leave **Block all public access** ticked.

**Step 4.** Under **Bucket Versioning**, choose **Enable**.

**Step 5.** Leave **Default encryption** as **SSE-S3**.

**Step 6.** Click **Create bucket**.

**Option B: AWS CLI**

```bash
export S3_BUCKET=hello-docker-releases-<something-unique>

aws s3api create-bucket \
  --bucket "$S3_BUCKET" \
  --region "$AWS_REGION" \
  --create-bucket-configuration LocationConstraint="$AWS_REGION"
# For us-east-1, leave out the --create-bucket-configuration line.

aws s3api put-bucket-versioning \
  --bucket "$S3_BUCKET" \
  --versioning-configuration Status=Enabled

aws s3api put-public-access-block \
  --bucket "$S3_BUCKET" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

**Check:** the bucket is listed, and its **Properties** tab shows **Bucket Versioning: Enabled**.

**Step 7.** Write the bucket name in your notes. It's the `S3_BUCKET` variable.

---

# 14. Configure GitHub OIDC Authentication

OIDC lets GitHub Actions get **temporary** AWS credentials, so no AWS keys are stored in GitHub.

How it works:

```text
GitHub job ──"I am repo OWNER/hello-docker, branch main" (signed token)──► AWS
AWS checks the role's trust policy ──► OK ──► temporary credentials (about 1 hour)
```

## 14.1 Add GitHub as an identity provider

Do this **once per AWS account**. If the provider already exists, skip to 14.2.

**Step 1.** Open **IAM → Identity providers**.

**Step 2.** Click **Add provider**.

**Step 3.** Provider type: **OpenID Connect**.

**Step 4.** Provider URL: `https://token.actions.githubusercontent.com`

**Step 5.** Audience: `sts.amazonaws.com`

**Step 6.** Click **Add provider**.

**Check:** `token.actions.githubusercontent.com` appears in the list.

## 14.2 Create the build role

The build role is used by the job that pushes images and uploads the manifest.

**Create the role:**

**Step 1.** Open **IAM → Roles → Create role**.

**Step 2.** Trusted entity type: **Web identity**.

**Step 3.** Identity provider: `token.actions.githubusercontent.com`.

**Step 4.** Audience: `sts.amazonaws.com`.

**Step 5.** GitHub organization: your GitHub username or organization (the `OWNER` in `github.com/OWNER/hello-docker`).

**Step 6.** GitHub repository: `hello-docker`.

**Step 7.** GitHub branch: `main`.

**Step 8.** Click **Next**. On **Add permissions**, don't tick anything, and click **Next** again. We add exact permissions below.

**Step 9.** Role name: `GitHubHelloDockerBuildRole`. Click **Create role**.

**Check the trust policy:**

**Step 10.** Open the new role and click the **Trust relationships** tab. It should look like this:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": "repo:OWNER/hello-docker:ref:refs/heads/main"
        }
      }
    }
  ]
}
```

The `sub` line is the important one: **only the `main` branch of this repository** can use the role.

> **Subject format:** some organizations configure a custom OIDC subject format. If AWS later refuses the login, compare the `sub` value with your repository's settings. A job that uses a GitHub Environment has an `environment:<name>` subject instead of `ref:refs/heads/main` (see 14.4).

## 14.3 Give the build role its permissions

**Step 1.** Still in `GitHubHelloDockerBuildRole`, open the **Permissions** tab.

**Step 2.** Click **Add permissions → Create inline policy**.

**Step 3.** Click the **JSON** tab, delete what's there, and paste the following. **Replace `REGION`, `ACCOUNT_ID` and `YOUR_BUCKET`.**

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "EcrLogin",
      "Effect": "Allow",
      "Action": "ecr:GetAuthorizationToken",
      "Resource": "*"
    },
    {
      "Sid": "EcrPush",
      "Effect": "Allow",
      "Action": [
        "ecr:BatchCheckLayerAvailability",
        "ecr:InitiateLayerUpload",
        "ecr:UploadLayerPart",
        "ecr:CompleteLayerUpload",
        "ecr:PutImage",
        "ecr:BatchGetImage"
      ],
      "Resource": [
        "arn:aws:ecr:REGION:ACCOUNT_ID:repository/hello-docker-api",
        "arn:aws:ecr:REGION:ACCOUNT_ID:repository/hello-docker-web"
      ]
    },
    {
      "Sid": "UploadManifest",
      "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::YOUR_BUCKET/releases/*"
    }
  ]
}
```

**Step 4.** Click **Next**, name the policy `build-ecr-s3`, then click **Create policy**.

**Step 5.** Copy the role's **ARN** from the top of the role page. It's the `AWS_BUILD_ROLE_ARN` variable.

## 14.4 Create the deployment role

The deploy job runs in the `production` **environment**, so its OIDC identity is `repo:OWNER/hello-docker:environment:production`. This role must trust exactly that.

**Create the role:**

**Step 1.** Repeat steps 1–8 of 14.2: **Web identity**, the same provider and audience, your organization, `hello-docker` and branch `main`.

**Step 2.** Role name: `GitHubHelloDockerDeployRole`. Click **Create role**.

**Fix the trust policy for the environment:**

**Step 3.** Open the role, click **Trust relationships**, then **Edit trust policy**.

**Step 4.** Change the `sub` line to:

```json
"token.actions.githubusercontent.com:sub": "repo:OWNER/hello-docker:environment:production"
```

**Step 5.** Click **Update policy**.

**Add permissions:**

**Step 6.** Open the **Permissions** tab and click **Add permissions → Create inline policy → JSON**.

**Step 7.** Paste this, replacing `REGION` and `ACCOUNT_ID`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "RunDeployScript",
      "Effect": "Allow",
      "Action": "ssm:SendCommand",
      "Resource": [
        "arn:aws:ssm:REGION::document/AWS-RunShellScript",
        "arn:aws:ec2:REGION:ACCOUNT_ID:instance/*"
      ]
    },
    {
      "Sid": "ReadDeployResult",
      "Effect": "Allow",
      "Action": "ssm:GetCommandInvocation",
      "Resource": "*"
    }
  ]
}
```

**Step 8.** Click **Next**, name it `deploy-ssm`, then click **Create policy**.

**Step 9.** Copy the role's **ARN**. It's the `AWS_DEPLOY_ROLE_ARN` variable.

> After section 16, you can tighten `instance/*` to `instance/<your-instance-id>`, so the role can only deploy to that one server.

The three roles separate the work:

| Role | Used by | Can do |
|---|---|---|
| `GitHubHelloDockerBuildRole` | `build-and-push` job | Push images to ECR, upload manifests to S3 |
| `GitHubHelloDockerDeployRole` | `deploy` job | Send the deploy command through SSM |
| `HelloDockerEC2Role` (section 16) | The EC2 instance | Pull images, accept SSM commands, write logs |

A build can never deploy, and a deploy can never push images.

## 14.5 Add the GitHub variables

**Step 1.** Open **GitHub → Settings → Secrets and variables → Actions → Variables**.

**Step 2.** Add `AWS_REGION`, `AWS_ACCOUNT_ID`, `AWS_BUILD_ROLE_ARN`, `AWS_DEPLOY_ROLE_ARN`, `ECR_API_REPOSITORY`, `ECR_WEB_REPOSITORY` and `S3_BUCKET` (see the table in 10.4).

**Step 3.** Add `EC2_INSTANCE_ID` and `APP_URL` after section 16.

---

# 15. Verify the ECR Repositories

**Step 1.** List the repositories:

```bash
aws ecr describe-repositories --region "$AWS_REGION" \
  --query "repositories[].repositoryUri" --output table
```

You should see:

```text
123456789012.dkr.ecr.eu-west-1.amazonaws.com/hello-docker-api
123456789012.dkr.ecr.eu-west-1.amazonaws.com/hello-docker-web
```

The registry address has this format:

```text
ACCOUNT_ID.dkr.ecr.REGION.amazonaws.com
```

A full image reference adds the repository and the tag:

```text
123456789012.dkr.ecr.eu-west-1.amazonaws.com/hello-docker-api:COMMIT_SHA
```

We tag images with the commit SHA, so we always know which code an image contains. Don't rely only on `latest`, which says nothing about what is running.

---

# 16. Prepare EC2 for Deployment

## 16.1 Create the instance role, then launch EC2

**Create the instance role first:**

**Step 1.** Open **IAM → Roles → Create role**.

**Step 2.** Trusted entity type: **AWS service**. Use case: **EC2**. Click **Next**.

**Step 3.** Search for and tick each of these policies:
- `AmazonSSMManagedInstanceCore`: lets SSM manage the server.
- `AmazonEC2ContainerRegistryReadOnly`: lets the server pull images from ECR.
- `CloudWatchAgentServerPolicy`: lets containers send logs to CloudWatch (section 23).

**Step 4.** Click **Next**, name the role `HelloDockerEC2Role`, then click **Create role**.

**Launch the instance:**

**Step 5.** Open **EC2 → Instances → Launch instances**.

**Step 6.** Name: `hello-docker`.

**Step 7.** Under **Application and OS Images**, choose **Amazon Linux 2023 AMI**.

**Step 8.** Instance type: `t3.small`.

**Step 9.** Key pair: choose **Proceed without a key pair**. We use SSM, not SSH.

**Step 10.** Under **Network settings**, click **Edit**:
- Keep **Auto-assign public IP: Enable**.
- Under the security group, **remove** the SSH rule.
- Click **Add security group rule**, choose type **HTTP**, port 80, source **Anywhere (0.0.0.0/0)**.

**Step 11.** Expand **Advanced details**, and set **IAM instance profile** to `HelloDockerEC2Role`.

**Step 12.** Click **Launch instance**.

**Step 13.** Open the instance and copy:
- the **Instance ID** (`i-0abc…`), for the `EC2_INSTANCE_ID` variable
- the **Public IPv4 address**, which gives the `APP_URL` variable: `http://<public-ip>`

> A stopped and started instance gets a new public IP address. To keep the same one, attach an **Elastic IP**: open **EC2 → Elastic IPs → Allocate**, then **Associate** it with the instance.

## 16.2 Check the instance role permissions

The managed policies from 16.1 cover everything the server needs. If you want least privilege, replace `AmazonEC2ContainerRegistryReadOnly` with this inline policy, which can only pull our two repositories:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": "ecr:GetAuthorizationToken", "Resource": "*" },
    {
      "Effect": "Allow",
      "Action": [
        "ecr:BatchCheckLayerAvailability",
        "ecr:GetDownloadUrlForLayer",
        "ecr:BatchGetImage"
      ],
      "Resource": [
        "arn:aws:ecr:REGION:ACCOUNT_ID:repository/hello-docker-api",
        "arn:aws:ecr:REGION:ACCOUNT_ID:repository/hello-docker-web"
      ]
    }
  ]
}
```

## 16.3 Connect to the instance and install Docker

**Step 1.** Open **EC2 → Instances**, select `hello-docker`, and click **Connect**.

**Step 2.** Choose the **Session Manager** tab and click **Connect**. A terminal opens in your browser.

> If **Connect** is greyed out, wait 2–3 minutes after launch. If it stays greyed out, check that the instance has `HelloDockerEC2Role` (16.1, step 11).

**Step 3.** Install and start Docker:

```bash
sudo dnf update -y
sudo dnf install -y docker
sudo systemctl enable --now docker
```

**Step 4.** Check that Docker is running:

```bash
docker --version
sudo systemctl status docker --no-pager
```

**Step 5.** Check that the AWS CLI and curl are available. Both come preinstalled on Amazon Linux 2023:

```bash
aws --version
curl --version
```

## 16.4 Verify SSM connectivity

**Step 1.** Open **Systems Manager → Fleet Manager**.

**Step 2.** Confirm that your instance is listed with **SSM Agent ping status: Online**.

**Step 3.** Or check from your laptop:

```bash
aws ssm describe-instance-information --region "$AWS_REGION" \
  --query "InstanceInformationList[].{Id:InstanceId,Ping:PingStatus}" --output table
```

SSM needs outbound internet access from the instance (the default with a public IP) or VPC endpoints.

## 16.5 Create the database settings file

The database password lives **only on this server**.

**Step 1.** In the Session Manager terminal, create the folder:

```bash
sudo mkdir -p /opt/hello-docker
```

**Step 2.** Create the database settings file. Choose your own long password:

```bash
sudo tee /opt/hello-docker/db.env > /dev/null <<'EOF'
POSTGRES_USER=hello
POSTGRES_PASSWORD=change-me-to-a-long-random-password
POSTGRES_DB=hello
EOF
```

**Step 3.** Make the file readable only by root:

```bash
sudo chmod 600 /opt/hello-docker/db.env
```

> Avoid `@`, `:`, `/` and `#` in the password, because it goes inside a URL.

---

# 17. Build and Push Docker Images to ECR

Do this **once by hand** from your laptop, so every command in the automated workflow is already familiar.

## 17.1 The image tagging strategy

Both images get the same tag, the commit SHA:

```text
hello-docker-api:COMMIT_SHA
hello-docker-web:COMMIT_SHA
```

Then you always know which `api` and which `web` came from the same commit.

## 17.2 Log Docker in to ECR

**Step 1.** Run:

```bash
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin \
  "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"
```

You should see `Login Succeeded`.

## 17.3 Build both images

**Step 1.** Run:

```bash
docker build -t hello-docker-api:local ./api
docker build -t hello-docker-web:local ./web
```

## 17.4 Tag both images

**Step 1.** Run:

```bash
SHA=$(git rev-parse HEAD)
REGISTRY="$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"

docker tag hello-docker-api:local "$REGISTRY/hello-docker-api:$SHA"
docker tag hello-docker-web:local "$REGISTRY/hello-docker-web:$SHA"
```

## 17.5 Push both images

**Step 1.** Run:

```bash
docker push "$REGISTRY/hello-docker-api:$SHA"
docker push "$REGISTRY/hello-docker-web:$SHA"
```

**Step 2.** Check that ECR has them:

```bash
aws ecr describe-images --repository-name hello-docker-api --region "$AWS_REGION" \
  --query "imageDetails[].imageTags" --output table
aws ecr describe-images --repository-name hello-docker-web --region "$AWS_REGION" \
  --query "imageDetails[].imageTags" --output table
```

**Step 3.** Or check in the console: open **Amazon ECR → Repositories → hello-docker-api → Images**.

Both images should have the same commit SHA tag.

> **Apple Silicon (M1/M2/M3):** add `--platform linux/amd64` to `docker build`, because the EC2 instance uses an Intel/AMD processor.

---

# 18. Upload Deployment Artifacts to S3

An image contains the application. A **manifest** records the release: which commit, and which images.

```json
{
  "application": "hello-docker",
  "commit": "COMMIT_SHA",
  "environment": "production",
  "api_image": "API_IMAGE_URI",
  "web_image": "WEB_IMAGE_URI"
}
```

**Step 1.** Create the manifest inside a GitHub Actions job:

```yaml
- name: Create release manifest
  run: |
    mkdir -p release
    cat > release/manifest.json <<EOF
    {
      "application": "hello-docker",
      "commit": "${IMAGE_TAG}",
      "environment": "production",
      "api_image": "${REGISTRY}/${ECR_API_REPOSITORY}:${IMAGE_TAG}",
      "web_image": "${REGISTRY}/${ECR_WEB_REPOSITORY}:${IMAGE_TAG}"
    }
    EOF
```

**Step 2.** Upload it to S3:

```yaml
- name: Upload manifest to S3
  run: |
    aws s3 cp release/manifest.json \
      "s3://${S3_BUCKET}/releases/${IMAGE_TAG}/manifest.json"
```

**Step 3.** Also save it as a GitHub artifact:

```yaml
- name: Upload GitHub artifact
  uses: actions/upload-artifact@v7
  with:
    name: release-manifest
    path: release/manifest.json
    retention-days: 7
```

**Step 4.** After the workflow in section 20 runs, find the manifest in S3: open **Amazon S3 → your bucket → releases/ →** the commit folder **→ manifest.json**.

Each release is now recorded in three places:

```text
Amazon ECR:      hello-docker-api:COMMIT_SHA
                 hello-docker-web:COMMIT_SHA
Amazon S3:       releases/COMMIT_SHA/manifest.json
GitHub Actions:  release-manifest artifact
```

---

# 19. Deploy to EC2 Using SSM

## 19.1 The deployment folder

You created `/opt/hello-docker` in section 16.5. It contains:

```text
/opt/hello-docker/
├── db.env        database settings (16.5)
└── deploy.sh     deployment script (19.2)
```

## 19.2 Create the deployment script

**Step 1.** Open a Session Manager terminal on the instance (16.3, steps 1–2).

**Step 2.** Paste the following. **Before pressing Enter, set `REGION` and `ACCOUNT_ID` to your own values.**

```bash
sudo tee /opt/hello-docker/deploy.sh > /dev/null <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

REGION="eu-west-1"
ACCOUNT_ID="123456789012"

REGISTRY="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com"
TAG="${1:?usage: deploy.sh <image-tag>}"
API_IMAGE="${REGISTRY}/hello-docker-api:${TAG}"
WEB_IMAGE="${REGISTRY}/hello-docker-web:${TAG}"

source /opt/hello-docker/db.env

echo "Deploying release ${TAG}"

# 1. Log in to ECR and download the new images
aws ecr get-login-password --region "$REGION" |
  docker login --username AWS --password-stdin "$REGISTRY"
docker pull "$API_IMAGE"
docker pull "$WEB_IMAGE"

# 2. Private network so containers can reach each other by name
docker network create hello-docker 2>/dev/null || true

# 3. Database: started once, keeps its data in the "db-data" volume
if ! docker ps --format '{{.Names}}' | grep -qx db; then
  docker rm -f db 2>/dev/null || true
  docker run -d \
    --name db \
    --network hello-docker \
    --restart unless-stopped \
    --env-file /opt/hello-docker/db.env \
    -v db-data:/var/lib/postgresql \
    postgres:18-alpine
  echo "Waiting for the database..."
  until docker exec db pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; do sleep 2; done
fi

# 4. Replace api and web (the api applies migrations when it starts)
docker rm -f api web 2>/dev/null || true

docker run -d \
  --name api \
  --network hello-docker \
  --restart unless-stopped \
  -e DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@db:5432/${POSTGRES_DB}" \
  "$API_IMAGE"

docker run -d \
  --name web \
  --network hello-docker \
  --restart unless-stopped \
  -p 80:80 \
  "$WEB_IMAGE"

echo "Containers started for ${TAG}"
EOF
```

**Step 3.** Make the script executable:

```bash
sudo chmod +x /opt/hello-docker/deploy.sh
```

Why the names matter:

- nginx in the `web` image forwards `/api/` to `http://api:3000`, so the API container **must** be named `api`.
- The API connects to the host `db`, so the database container **must** be named `db`.
- Only `web` publishes a port (80). The API and database stay private on the Docker network.

## 19.3 Test the script by hand on EC2

**Step 1.** In the Session Manager terminal, run the script with the SHA you pushed in section 17:

```bash
sudo /opt/hello-docker/deploy.sh <COMMIT_SHA>
```

**Step 2.** Check that all three containers are running:

```bash
sudo docker ps
```

**Step 3.** Check the logs:

```bash
sudo docker logs api    # should show "No pending migrations" or "applied", then "listening on port 3000"
sudo docker logs web
sudo docker logs db
```

**Step 4.** Test the app from the server:

```bash
curl http://localhost/api/health
```

**Step 5.** Open `http://<public-ip>` in your browser.

## 19.4 Run the deployment through SSM

This is what GitHub Actions will do: send the command through SSM instead of typing it.

**Step 1.** From your laptop, send the command:

```bash
INSTANCE_ID=i-0abc123def4567890
IMAGE_TAG=<COMMIT_SHA>

COMMAND_ID=$(aws ssm send-command \
  --instance-ids "$INSTANCE_ID" \
  --document-name AWS-RunShellScript \
  --parameters "commands=[\"/opt/hello-docker/deploy.sh $IMAGE_TAG\"]" \
  --query "Command.CommandId" \
  --output text)
echo "$COMMAND_ID"
```

**Step 2.** Wait for it to finish:

```bash
aws ssm wait command-executed --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID"
```

**Step 3.** Read the result:

```bash
aws ssm get-command-invocation \
  --command-id "$COMMAND_ID" \
  --instance-id "$INSTANCE_ID" \
  --query "{Status:Status,Output:StandardOutputContent,Error:StandardErrorContent}"
```

**Step 4.** In the console, open **Systems Manager → Run Command → Command history** to see the same command.

SSM runs commands as `root`, so the script doesn't need `sudo` there. The workflow must **fail** if the SSM command fails (section 20 handles this).

---

# 20. The Complete CI/CD Workflow

Now we combine every concept into two workflows:

| File | Name | Runs when | Does |
|---|---|---|---|
| `ci.yaml` | `CI` | Every push and pull request to `main` | Installs dependencies (cached), type-checks the API, builds the web app |
| `deploy.yaml` | `Deploy` | **After CI passes** on `main` (`workflow_run`), or from the **Run workflow** button (`workflow_dispatch`) | Builds and pushes images, uploads the manifest, deploys through SSM, runs the health check |

Separating them means **pull requests are checked but never deployed**, and **nothing is deployed unless CI passed**.

## 20.1 Create `ci.yaml`

**Step 1.** Delete `first-workflow.yaml`, because it was only practice.

**Step 2.** Create `.github/workflows/ci.yaml`:

```yaml
name: CI    # deploy.yaml listens for this exact name

on:
  push:
    branches: [main]
    paths:
      - "api/**"
      - "web/**"
      - ".github/workflows/**"
  pull_request:
    branches: [main]
  workflow_dispatch:

permissions: {}

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    name: Check api and web
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: read

    steps:
      - name: Checkout
        uses: actions/checkout@v7

      - name: Setup Bun
        uses: oven-sh/setup-bun@v2
        with:
          bun-version: "1"

      - name: Cache Bun dependencies
        uses: actions/cache@v6
        with:
          path: ~/.bun/install/cache
          key: bun-${{ runner.os }}-${{ hashFiles('api/bun.lock', 'web/bun.lock') }}
          restore-keys: |
            bun-${{ runner.os }}-

      - name: Install api dependencies
        working-directory: api
        run: bun install --frozen-lockfile

      - name: Check api (Prisma client + type-check)
        working-directory: api
        env:
          DATABASE_URL: postgresql://placeholder@localhost/placeholder
        run: bun run build

      - name: Install web dependencies
        working-directory: web
        run: bun install --frozen-lockfile

      - name: Build web
        working-directory: web
        run: bun --bun run build
```

## 20.2 Create `deploy.yaml`

**Step 1.** Create `.github/workflows/deploy.yaml`:

```yaml
name: Deploy

on:
  workflow_run:
    workflows: [CI]          # start after the "CI" workflow…
    types: [completed]       # …finishes…
    branches: [main]         # …on main
  workflow_dispatch:         # plus a manual "Run workflow" button

permissions: {}

jobs:

  # =====================================
  # JOB 1: BUILD AND PUSH
  # =====================================

  build-and-push:
    name: Build and push images
    # "completed" also fires when CI fails, so continue only if CI passed
    # on a push (pull requests never deploy), or on a manual run
    if: >-
      github.event_name == 'workflow_dispatch' ||
      (github.event.workflow_run.conclusion == 'success' &&
       github.event.workflow_run.event == 'push')

    runs-on: ubuntu-latest
    timeout-minutes: 30

    permissions:
      contents: read
      id-token: write

    outputs:
      image_tag: ${{ steps.release.outputs.image_tag }}

    env:
      # the exact commit CI tested (or the latest main for a manual run)
      IMAGE_TAG: ${{ github.event.workflow_run.head_sha || github.sha }}
      ECR_API_REPOSITORY: ${{ vars.ECR_API_REPOSITORY }}
      ECR_WEB_REPOSITORY: ${{ vars.ECR_WEB_REPOSITORY }}
      S3_BUCKET: ${{ vars.S3_BUCKET }}

    steps:
      - name: Checkout the commit CI tested
        uses: actions/checkout@v7
        with:
          ref: ${{ env.IMAGE_TAG }}

      - name: Configure AWS credentials (OIDC)
        uses: aws-actions/configure-aws-credentials@v6
        with:
          role-to-assume: ${{ vars.AWS_BUILD_ROLE_ARN }}
          aws-region: ${{ vars.AWS_REGION }}

      - name: Login to Amazon ECR
        id: ecr-login
        uses: aws-actions/amazon-ecr-login@v2

      - name: Setup Docker Buildx
        uses: docker/setup-buildx-action@v4

      - name: Build and push api
        uses: docker/build-push-action@v7
        with:
          context: ./api
          push: true
          tags: ${{ steps.ecr-login.outputs.registry }}/${{ env.ECR_API_REPOSITORY }}:${{ env.IMAGE_TAG }}
          cache-from: type=gha,scope=api
          cache-to: type=gha,mode=max,scope=api

      - name: Build and push web
        uses: docker/build-push-action@v7
        with:
          context: ./web
          push: true
          tags: ${{ steps.ecr-login.outputs.registry }}/${{ env.ECR_WEB_REPOSITORY }}:${{ env.IMAGE_TAG }}
          cache-from: type=gha,scope=web
          cache-to: type=gha,mode=max,scope=web

      - name: Set release output
        id: release
        run: echo "image_tag=${IMAGE_TAG}" >> "$GITHUB_OUTPUT"

      - name: Create release manifest
        env:
          REGISTRY: ${{ steps.ecr-login.outputs.registry }}
        run: |
          mkdir -p release
          cat > release/manifest.json <<EOF
          {
            "application": "hello-docker",
            "commit": "${IMAGE_TAG}",
            "environment": "production",
            "api_image": "${REGISTRY}/${ECR_API_REPOSITORY}:${IMAGE_TAG}",
            "web_image": "${REGISTRY}/${ECR_WEB_REPOSITORY}:${IMAGE_TAG}"
          }
          EOF

      - name: Upload manifest to S3
        run: |
          aws s3 cp release/manifest.json \
            "s3://${S3_BUCKET}/releases/${IMAGE_TAG}/manifest.json"

      - name: Upload GitHub artifact
        uses: actions/upload-artifact@v7
        with:
          name: release-manifest
          path: release/manifest.json
          retention-days: 7

  # =====================================
  # JOB 2: DEPLOY
  # =====================================

  deploy:
    name: Deploy to EC2
    needs: build-and-push

    runs-on: ubuntu-latest
    timeout-minutes: 15

    environment: production          # waits for approval (section 12)

    concurrency:
      group: production-deployment
      cancel-in-progress: false      # never stop a deploy halfway through

    permissions:
      contents: read
      id-token: write

    env:
      INSTANCE_ID: ${{ vars.EC2_INSTANCE_ID }}
      IMAGE_TAG: ${{ needs.build-and-push.outputs.image_tag }}

    steps:
      - name: Download release manifest
        uses: actions/download-artifact@v8
        with:
          name: release-manifest

      - name: Show what is being deployed
        run: cat manifest.json

      - name: Configure AWS credentials (OIDC)
        uses: aws-actions/configure-aws-credentials@v6
        with:
          role-to-assume: ${{ vars.AWS_DEPLOY_ROLE_ARN }}
          aws-region: ${{ vars.AWS_REGION }}

      - name: Send deployment command
        id: deployment
        run: |
          COMMAND_ID=$(aws ssm send-command \
            --instance-ids "$INSTANCE_ID" \
            --document-name AWS-RunShellScript \
            --parameters "commands=[\"/opt/hello-docker/deploy.sh $IMAGE_TAG\"]" \
            --query "Command.CommandId" \
            --output text)
          echo "command_id=$COMMAND_ID" >> "$GITHUB_OUTPUT"

      - name: Wait for deployment
        env:
          COMMAND_ID: ${{ steps.deployment.outputs.command_id }}
        run: |
          for i in $(seq 1 60); do
            STATUS=$(aws ssm get-command-invocation \
              --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" \
              --query Status --output text 2>/dev/null || echo Pending)
            case "$STATUS" in
              Pending|InProgress|Delayed) sleep 5 ;;
              *) break ;;
            esac
          done
          echo "SSM status: $STATUS"
          [ "$STATUS" = "Success" ]

      - name: Retrieve deployment result
        if: always()     # also runs after a failure, to show the reason
        env:
          COMMAND_ID: ${{ steps.deployment.outputs.command_id }}
        run: |
          if [ -n "$COMMAND_ID" ]; then
            aws ssm get-command-invocation \
              --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" \
              --query "{Status:Status,Output:StandardOutputContent,Error:StandardErrorContent}" || true
          fi

      - name: Verify application
        env:
          APP_URL: ${{ vars.APP_URL }}
        run: |
          for attempt in $(seq 1 12); do
            if curl -fsS "$APP_URL/api/health"; then
              echo
              echo "Application is healthy"
              exit 0
            fi
            sleep 5
          done
          echo "Application health check failed"
          exit 1
```

## 20.3 Run the pipeline

**Step 1.** Commit and push both workflows:

```bash
git add .github/workflows/
git commit -m "Add CI and Deploy workflows"
git push origin main
```

**Step 2.** Open the **Actions** tab. **CI** starts.

**Step 3.** When CI turns green, **Deploy** starts by itself.

**Step 4.** When `build-and-push` finishes, the `deploy` job shows **Waiting for review**. Click **Review deployments**, tick `production`, then click **Approve and deploy**.

**Step 5.** Watch the deploy steps. **Verify application** should print `{"status":"ok","service":"api","database":"ok"}`.

**Step 6.** Open `http://<public-ip>` in a browser.

**Step 7.** Try the manual button: open **Actions → Deploy → Run workflow → Run workflow**.

## 20.4 Important workflow notes

1. `workflow_run` only triggers once `deploy.yaml` is on `main`.
2. The name `CI` in `workflows: [CI]` must exactly match `name: CI` in `ci.yaml`.
3. `types: [completed]` includes failed CI runs. The `if:` lets only passed CI runs from pushes continue.
4. `head_sha` makes Deploy build **the exact commit CI tested**, even if newer commits arrived in the meantime.
5. Each image is built from its own folder (`./api`, `./web`) and Dockerfile.
6. `build-and-push` uses the build role, and `deploy` uses the deployment role.
7. The `deploy` job's environment (`production`) must match the deploy role's trust policy (`environment:production`).
8. `APP_URL` must be reachable from GitHub's runners, so port 80 must be open to the internet.
9. `always()` is used **only** to print diagnostics, never to force a deployment.
10. For production, pin actions to commit SHAs (11.4), and consider a deployment strategy without downtime (21.3).

## 20.5 The job dependency graph

```text
   push to main
        |
        v
  CI: check api and web
        |  passed?
        v
  Deploy: build-and-push  ──► ECR + S3 + artifact
        |
        v
  Deploy: deploy (approval) ──► SSM ──► EC2
        |
        v
  health check
```

| Event | CI | build-and-push | deploy |
|---|---|---|---|
| Pull request to main | ✅ runs | skipped | skipped |
| Push to main, CI fails | ❌ | skipped | skipped |
| Push to main, CI passes | ✅ | ✅ | ✅ after approval |
| Run workflow button | (not needed) | ✅ | ✅ after approval |

---

# 21. Health Checks and Rollback

## 21.1 Why health checks?

- A successful Docker build doesn't guarantee a working application.
- A successful image push doesn't guarantee a successful deployment.
- A running container doesn't guarantee a healthy application.

So we check the application **after** deploying it:

```bash
curl -fsS http://<public-ip>/api/health
```

Our `/api/health` runs a real database query, so it fails if the API **or** the database is broken.

## 21.2 Keep the last successful release

**Step 1.** Add this step to the end of the `deploy` job in `deploy.yaml`, after **Verify application**:

```yaml
      - name: Record last good release
        run: |
          aws ssm send-command \
            --instance-ids "$INSTANCE_ID" \
            --document-name AWS-RunShellScript \
            --parameters "commands=[\"echo $IMAGE_TAG > /opt/hello-docker/last-good-tag\"]" \
            --output text --query Command.CommandId
```

**Step 2.** After the next successful deployment, check the tag on EC2:

```bash
cat /opt/hello-docker/last-good-tag
```

This step only runs when the health check passed, so the file always holds a release that worked.

## 21.3 Basic rollback strategy

If a new deployment fails:

1. Read the last good tag: `cat /opt/hello-docker/last-good-tag`.
2. Deploy it again: `sudo /opt/hello-docker/deploy.sh $(cat /opt/hello-docker/last-good-tag)`.
3. Check the health URL again.
4. Report that a rollback happened.

The old images are still in ECR, so rolling back is just deploying an older tag.

Things to know:

- The very first deployment has no previous release to roll back to.
- Our script stops the old containers before starting the new ones, which causes a few seconds of downtime. Production systems use **blue/green** or **rolling** deployments to avoid that.
- Database migrations aren't undone by a rollback. Write migrations that the previous version of the app can still work with.

## 21.4 Practice rollback

**Step 1.** Deploy a working release, and note its SHA from the Actions run.

**Step 2.** Break the app on purpose. For example, in `api/src/index.ts`, make the health check always fail:

```ts
app.get('/api/health', (_req, res) => { res.status(500).json({ status: 'broken' }); });
```

**Step 3.** Push. CI passes, because the code compiles, and Deploy pushes the images and deploys.

**Step 4.** Watch **Verify application** fail.

**Step 5.** On EC2, roll back:

```bash
sudo /opt/hello-docker/deploy.sh $(cat /opt/hello-docker/last-good-tag)
curl http://localhost/api/health
```

**Step 6.** Undo the code change and push again.

---

# 22. Docker Build Caching

Docker **layer** caching is different from Bun **dependency** caching (section 8). It reuses unchanged steps from the Dockerfile.

The deploy workflow already uses it:

```yaml
- name: Setup Docker Buildx
  uses: docker/setup-buildx-action@v4

- name: Build and push api
  uses: docker/build-push-action@v7
  with:
    context: ./api
    push: true
    tags: <registry>/hello-docker-api:<tag>
    cache-from: type=gha,scope=api
    cache-to: type=gha,mode=max,scope=api
```

- `type=gha` stores the layers in GitHub's cache.
- `scope=api` and `scope=web` keep the two images' caches separate.
- `mode=max` caches the layers of every build stage, not just the final one.

Our Dockerfiles copy `package.json` and `bun.lock` **before** the source code. If only source code changed, the slow `bun install` layer comes from the cache.

**Step 1.** Run Deploy once and note how long **Build and push api** takes.

**Step 2.** Run Deploy again without changing anything (**Run workflow**). The log shows `CACHED` for most steps, and the build is much faster.

**Step 3.** Change one line in `api/src/index.ts` and push.

**Step 4.** In the build log, the `bun install` layer is `CACHED`, and only the layers after `COPY src` are rebuilt.

**Step 5.** Add a package to `api/package.json` and push. Now `bun install` runs again.

---

# 23. Monitoring with CloudWatch

## 23.1 Why monitor?

After a deployment we need to know that the application **keeps** working. CloudWatch provides:

- Metrics, such as CPU and network.
- Logs, from our containers.
- Alarms, which notify you when something crosses a limit.
- Dashboards.

## 23.2 Send container logs to CloudWatch

The instance role already has `CloudWatchAgentServerPolicy` (16.1), which allows writing logs.

**Step 1.** On EC2, edit `deploy.sh`:

```bash
sudo nano /opt/hello-docker/deploy.sh
```

**Step 2.** Add these flags to the `docker run` command for **`api`**, before the image name:

```bash
  --log-driver=awslogs \
  --log-opt awslogs-region="$REGION" \
  --log-opt awslogs-group=/apps/hello-docker/api \
  --log-opt awslogs-create-group=true \
  --log-opt awslogs-stream=production \
```

**Step 3.** Add the same flags to the **`web`** `docker run`, with the group `/apps/hello-docker/web`.

**Step 4.** Save the file (in nano: `Ctrl+O`, `Enter`, then `Ctrl+X`).

**Step 5.** Deploy again: click **Run workflow** on the Deploy workflow, or run `deploy.sh` with the last tag.

> With `awslogs`, `docker logs api` no longer works on the server. Read the logs in CloudWatch instead.

## 23.3 View the logs

**Step 1.** Open **CloudWatch → Logs → Log groups**.

**Step 2.** Open `/apps/hello-docker/api`, then the `production` stream.

**Step 3.** Load `http://<public-ip>` in your browser a few times, then refresh the log stream to see the API's output.

## 23.4 Important metrics

| Component | Metric |
|---|---|
| EC2 | CPU utilization |
| EC2 | Network traffic |
| EC2 | Disk usage (needs the CloudWatch agent) |
| API | Request count and error rate |
| API | Response time |
| Frontend | Availability |
| Database | Connections and storage |
| Application | Health check failures |

**Step 1.** To see the built-in EC2 metrics, open **EC2 → Instances →** your instance **→ Monitoring** tab.

## 23.5 Create a CPU alarm

**Option A: AWS Console**

**Step 1.** Open **CloudWatch → Alarms → All alarms → Create alarm**.

**Step 2.** Click **Select metric → EC2 → Per-Instance Metrics**, tick **CPUUtilization** for your instance, then click **Select metric**.

**Step 3.** Statistic: **Average**. Period: **5 minutes**.

**Step 4.** Condition: **Greater than 80**.

**Step 5.** Under **Additional configuration**, set **Datapoints to alarm** to **2 out of 2**.

**Step 6.** Click **Next**. To get an email, choose **Create new topic**, enter your email address, and click **Create topic**. Otherwise, remove the notification.

**Step 7.** Click **Next**, name the alarm `hello-docker-high-cpu`, click **Next**, then click **Create alarm**.

**Step 8.** If you added an email, confirm the subscription from your inbox.

**Option B: AWS CLI**

```bash
aws cloudwatch put-metric-alarm \
  --alarm-name hello-docker-high-cpu \
  --namespace AWS/EC2 \
  --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value=<YOUR_INSTANCE_ID> \
  --statistic Average \
  --period 300 \
  --evaluation-periods 2 \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold
```

The alarm fires when average CPU stays above 80% for two five-minute periods in a row.

---

# 24. Troubleshooting Exercises

Break the pipeline on purpose to learn how failures look.

| Problem | What to check |
|---|---|
| Workflow doesn't start | `on:` events and branch filters |
| Workflow is skipped | Path filters and `if:` conditions |
| Deploy never starts after CI | Is `deploy.yaml` on `main`? Does `workflows: [CI]` match `name: CI` exactly? |
| Checkout fails | Repository access and `permissions:` |
| Bun install fails | `bun.lock` out of date (run `bun install` and commit), or the Bun version |
| Dependency cache misses | Cache path and cache key |
| Type-check or build fails | Read the log; fix the code |
| Docker build fails | Dockerfile and build context |
| Artifact is missing | Upload `path` and artifact `name` |
| AWS login fails (`Not authorized to perform sts:AssumeRoleWithWebIdentity`) | The OIDC provider, the trust policy `sub`, the role ARN variable and `id-token: write` |
| ECR push fails | The repository name and the build role's ECR permissions |
| S3 upload fails | The bucket name and the build role's S3 permission |
| SSM command fails | The managed node is Online in Fleet Manager, and the deploy role's SSM permissions |
| EC2 can't pull images | The instance role's ECR permission, and `REGION`/`ACCOUNT_ID` in `deploy.sh` |
| Frontend can't reach the backend (502) | The API container must be named `api`, on the `hello-docker` network |
| Health check fails | `docker logs api` (database password? migration error?) and that port 80 is open |

## Exercise 1: Break the build

**Step 1.** In `api/src/index.ts`, change `const PORT = process.env.PORT || 3000;` to `const PORT: number = "oops";`.

**Step 2.** Push.

**Step 3.** Watch CI fail at **Check api**. Deploy doesn't run at all.

**Step 4.** Undo the change and push again.

## Exercise 2: Break the cache

**Step 1.** In `ci.yaml`, change the cache key prefix from `bun-` to `bun-v2-`, then push.

**Step 2.** Watch the cache miss.

**Step 3.** Notice that the workflow still passes. A cache only saves time: without it, every package is downloaded again.

## Exercise 3: Break OIDC

**Step 1.** In IAM, edit the build role's trust policy and change `refs/heads/main` to `refs/heads/wrong`.

**Step 2.** Run Deploy (**Run workflow**).

**Step 3.** Watch **Configure AWS credentials** fail.

**Step 4.** Restore the trust policy.

## Exercise 4: Break the ECR push

**Step 1.** In the build role's inline policy, remove `"ecr:PutImage"`.

**Step 2.** Run Deploy.

**Step 3.** Watch **Build and push api** fail with an access denied error.

**Step 4.** Restore the permission.

## Exercise 5: Break the deployment

**Step 1.** On EC2, change `POSTGRES_PASSWORD` in `/opt/hello-docker/db.env`. The running database still has the **old** password.

**Step 2.** Run Deploy.

**Step 3.** Observe:
- The image push succeeds.
- SSM runs the deployment successfully.
- **Verify application** fails, because the API can't log in to the database.

**Step 4.** In a Session Manager terminal, run `sudo docker logs api` and find the error.

**Step 5.** Put the old password back and run Deploy again.

## Exercise 6: Test rollback

**Step 1.** Follow the steps in section 21.4.

## Exercise 7: Pull requests don't deploy

**Step 1.** Create a branch, change some text in `web/src/App.tsx`, push, and open a pull request.

**Step 2.** Confirm that CI runs on the pull request.

**Step 3.** Confirm that Deploy is **skipped**, or doesn't run at all.

---

# 25. Additional GitHub Actions Concepts

These are worth exploring once the main pipeline works.

## 25.1 Matrix builds

Run the same job with several configurations:

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        app: [api, web]
    steps:
      - uses: actions/checkout@v7
      - uses: oven-sh/setup-bun@v2
      - name: Install and build ${{ matrix.app }}
        working-directory: ${{ matrix.app }}
        env:
          DATABASE_URL: postgresql://placeholder@localhost/placeholder
        run: |
          bun install --frozen-lockfile
          bun --bun run build
```

This creates two parallel jobs, one for `api` and one for `web`. Matrices are also used to test several runtime versions or operating systems.

## 25.2 Reusable workflows

Several workflows can share one pipeline:

```yaml
jobs:
  deploy:
    uses: ./.github/workflows/reusable-deploy.yml
```

This is useful when an organization has many similar repositories.

## 25.3 Releases

Artifacts belong to one workflow run. **GitHub Releases** publish versioned files that stay available:

```text
v1.0.0
  ├── release manifest
  ├── build report
  └── other release files
```

## 25.4 Container vulnerability scanning

Scan images before deploying them:

1. Build the image.
2. Scan it. ECR can scan on push: open **ECR → Private registry → Settings → Scanning configuration**.
3. Fail the pipeline if the vulnerabilities break your policy.
4. Deploy only approved images.

## 25.5 Deployment concurrency

The deploy job already uses `concurrency: production-deployment`, so two deployments never overlap.

## 25.6 Artifact attestations and provenance

An **attestation** is signed proof of where and how an artifact was built. It's an important part of software supply-chain security. See `actions/attest-build-provenance`.

---

# 26. Final Lab Checklist

## GitHub Actions fundamentals

- [ ] Created a workflow.
- [ ] Understood workflow, job and step syntax.
- [ ] Used `uses` and `run`.
- [ ] Configured a runner.
- [ ] Checked out the repository code.
- [ ] Used expressions and contexts.
- [ ] Used multiple jobs.
- [ ] Used `needs`.
- [ ] Used conditional execution.
- [ ] Passed job outputs.

## Events and filtering

- [ ] Configured push events.
- [ ] Configured pull request events.
- [ ] Configured manual execution (`workflow_dispatch`).
- [ ] Chained workflows with `workflow_run`.
- [ ] Configured branch filters.
- [ ] Configured path filters.
- [ ] Configured tag filters.

## Caching and artifacts

- [ ] Cached Bun dependencies.
- [ ] Saw a cache hit.
- [ ] Saw a cache miss.
- [ ] Uploaded a GitHub artifact.
- [ ] Downloaded an artifact in another job.
- [ ] Used Docker Buildx caching.

## Permissions and security

- [ ] Understood `GITHUB_TOKEN`.
- [ ] Configured least-privilege permissions.
- [ ] Configured workflow environment variables.
- [ ] Configured repository variables.
- [ ] Understood secrets.
- [ ] Created a `production` environment.
- [ ] Configured deployment approval.
- [ ] Understood OIDC.
- [ ] Configured AWS trust policies.
- [ ] Used no long-lived AWS keys in GitHub.

## AWS deployment

- [ ] Created the ECR repositories.
- [ ] Created the S3 bucket.
- [ ] Created the build, deploy and EC2 roles.
- [ ] Launched EC2 and registered it with SSM.
- [ ] Installed Docker and created `deploy.sh` on EC2.
- [ ] Built the api and web images.
- [ ] Tagged images with a commit SHA.
- [ ] Pushed images to ECR.
- [ ] Created a release manifest.
- [ ] Uploaded the manifest to S3.
- [ ] Uploaded the manifest as a GitHub artifact.
- [ ] Deployed using SSM.
- [ ] Verified the application with the health check.
- [ ] Practiced rollback.

## Monitoring and troubleshooting

- [ ] Configured CloudWatch logging.
- [ ] Viewed application logs.
- [ ] Identified important EC2 and application metrics.
- [ ] Created a CloudWatch alarm.
- [ ] Diagnosed a failed CI run.
- [ ] Diagnosed an AWS authentication failure.
- [ ] Diagnosed a failed deployment.

---

# Official Documentation

### GitHub Actions

- Workflow syntax: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
- Events (including `workflow_run`): https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- Expressions: https://docs.github.com/en/actions/reference/workflows-and-actions/expressions
- Contexts: https://docs.github.com/en/actions/reference/workflows-and-actions/contexts
- Caching: https://docs.github.com/en/actions/using-workflows/caching-dependencies-to-speed-up-workflows
- Artifacts: https://docs.github.com/en/actions/using-workflows/storing-workflow-data-as-artifacts
- Environments: https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments

### AWS

- OIDC identity providers: https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_create_oidc.html
- Amazon ECR: https://docs.aws.amazon.com/AmazonECR/latest/userguide/what-is-ecr.html
- Systems Manager Run Command: https://docs.aws.amazon.com/systems-manager/latest/userguide/run-command.html
- CloudWatch: https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html

### Tools

- Bun: https://bun.sh/docs
- Prisma: https://www.prisma.io/docs

---

## Final Outcome

At the end of this lab, the application has a repeatable deployment process:

```text
Developer pushes code
        |
        v
CI workflow starts
        |
        v
Bun dependencies are restored from the cache
        |
        v
api is type-checked, web is built
        |
        v
CI passed on main → Deploy workflow starts (workflow_run)
        |
        v
AWS login through OIDC (no stored keys)
        |
        v
Images pushed to ECR, manifest uploaded to S3
        |
        v
Approval for production
        |
        v
SSM runs deploy.sh on EC2 (db keeps its data; api applies migrations)
        |
        v
Health check verifies the API and the database
        |
        v
CloudWatch collects logs
```

The central lesson: **CI/CD isn't just running `docker build` automatically.** It's a controlled process that checks the code, produces identifiable releases, publishes them securely, deploys them, and verifies the result.

Work through the sections in order. Understand each concept on its own first, then combine them into the complete pipeline.
