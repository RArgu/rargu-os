---
title: InstaCAD
short: InstaCAD
year: 2026
stack: [Python, build123d, MCP, Three.js, JavaScript]
links: [https://github.com/ballista-dev/InstaCAD]
status: in-progress
summary: An AI-native mini-CAD. An agent writes build123d models through MCP; I pick faces and change sizes in a live viewer.
---

# InstaCAD

Status: in progress. It works today in Claude Code and Codex.

## What it is

An AI-native mini-CAD. I ask my agent (Claude Code or Codex) for a part. The agent writes a build123d (OpenCascade) model through the InstaCAD MCP server, and I see it in a Three.js viewer on localhost. There I pick a part, a face or an edge, change sizes, move parts and preview joints. The agent reads my pick with `get_selection`, so "make this face 20 mm longer" means the face I clicked.

Every change is a snapshot in a history tree, with undo, redo and restore. Each part gets print checks. Bought parts, like motors and batteries, stay out of the print, and one click sends a 3MF of the printed parts to the slicer. It also has mass properties, an interference check between parts, and standard parts (SG90, MG996R, NEMA17).

## Why I'm building it

I want to describe a part to an agent and point at the face I mean, instead of dragging sketches around in a full CAD tool. build123d gives real, exact CAD that an LLM can write, so the agent does the modelling and I do the looking and pointing.

## What was hard

- **Keeping the viewer and the agent on the same model.** Every build has a generation. A pick from an older build is marked stale after a rebuild, and a pick from another model is cleared, so the agent never edits the wrong face.
- **Keeping the server alive.** Model code runs in a separate worker process, so a crash or a hang in a model never takes the server down.
- **One-command install.** It runs with uvx, and a public plugin marketplace installs it in Claude Code or Codex.

I built it spec-first: more than 20 specs, each with an independent Codex critique and a code review, about 500 Python unit tests and 117 Playwright browser tests. I test it on Windows and checked it live inside the Codex desktop app.

## Install

In Claude Code: `claude plugin marketplace add ballista-dev/InstaCAD`, then `claude plugin install instacad@instacad`. Codex has the same two steps. The details are in the [repo](https://github.com/ballista-dev/InstaCAD).
