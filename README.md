# ReadIt2Me Chrome 插件

一款使用小米 mimo-v2-tts API 将选中文字朗读出来的 Chrome 插件。

## 功能特性

- 在任何网页上选中文字，即可朗读
- 多种朗读风格（台湾腔、变快、变慢、活泼、温柔）
- 长文本分段连续播放
- 播放/暂停/停止控制
- 可配置设置（API 密钥、音色、风格、分段大小）

## 安装步骤

1. 打开 Chrome，进入 `chrome://extensions/`
2. 开启右上角的"开发者模式"
3. 点击"加载已解压的扩展程序"
4. 选择 `readIt2me` 目录

## 配置步骤

1. 点击 Chrome 工具栏中的插件图标
2. 点击"设置"链接
3. 输入您的小米 Mimo API 密钥
4. 选择您偏好的音色和风格
5. 点击"保存设置"

## 使用方法

1. 在任意网页上选中文本
2. 点击 ReadIt2Me 插件图标
3. 点击"播放"开始朗读
4. 使用"暂停/停止"按钮控制播放

## API 说明

使用小米 mimo-v2-tts API。文本会自动分段（默认每段 500 字符）进行合成。

## 文件说明

- `manifest.json` - 插件配置文件
- `background.js` - API 调用服务脚本
- `content.js` - 文本选择内容脚本
- `popup.html/css/js` - 弹出窗口界面
- `settings.html/css/js` - 设置页面
- `audioQueue.js` - 音频队列管理器
