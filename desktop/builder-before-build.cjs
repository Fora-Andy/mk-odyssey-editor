/**
 * electron-builder beforeBuild hook.
 *
 * 前端已由 Vite 完整打包，主进程只用 Electron/Node 内置模块，不需要把仓库根目录
 * 的 production 依赖（React、xlsx、ag-psd 等）再复制进 app.asar。
 * 返回 false 表示依赖由项目自行处理、electron-builder 不收集 node_modules。
 */
module.exports = async () => false;
