# Contributing to Storager

Thank you for your interest in contributing to Storager! This document provides guidelines and instructions for contributing.

## Code of Conduct

- Be respectful and inclusive
- Welcome newcomers and help them get started
- Focus on constructive feedback

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/your-username/storager.git`
3. Create a branch: `git checkout -b feature/my-new-feature`
4. Install dependencies: `npm install`
5. Make your changes
6. Run tests and linting: `npm run build`
7. Commit your changes: `git commit -m "feat: add new feature"`
8. Push to your fork: `git push origin feature/my-new-feature`
9. Open a Pull Request

## Development Setup

- Node.js 18+ and npm 9+
- Run `npm install` to install dependencies
- Run `npm run dev` to start the development server
- The app requires Google Cloud OAuth credentials configured in `.env`

## Project Structure

- `src/main/` - Electron main process (Express backend)
- `src/preload/` - Electron preload script (secure IPC bridge)
- `src/renderer/` - React frontend (Vite + MUI)

## Commit Conventions

- `feat:` - New features
- `fix:` - Bug fixes
- `docs:` - Documentation changes
- `style:` - Code style changes (formatting, etc.)
- `refactor:` - Code refactoring
- `test:` - Adding or updating tests
- `chore:` - Maintenance tasks

## Reporting Bugs

Please open an issue with:
- Description of the bug
- Steps to reproduce
- Expected vs actual behavior
- OS and version information
