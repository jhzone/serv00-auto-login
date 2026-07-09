# Serv00 自动登录（GitHub Actions）

每月 1 号北京时间早上 8:00（UTC 0:00）自动登录 Serv00 控制面板，防止账号因长期未登录被回收。

## 使用方式

### 1. Fork 本仓库
点击右上角 **Fork**，将仓库复制到你的 GitHub 账号下。

### 2. 设置 GitHub Secrets

在仓库 **Settings → Secrets and variables → Actions → New repository secret**，添加以下 Secret：

| Secret 名称 | 值示例 |
|-------------|--------|
| `SITES` | `{"https://panel11.serv00.com":{"username":"your_user1","password":"your_pass1"},"https://panel12.serv00.com":{"username":"your_user2","password":"your_pass2"}}` |

#### SITES 格式

```json
{
  "https://panel11.serv00.com": {
    "username": "your_user1",
    "password": "your_pass1"
  },
  "https://panel12.serv00.com": {
    "username": "your_user2",
    "password": "your_pass2"
  }
}
```

支持任意多个站点，增加或减少对象条目即可。

### 3. 运行 Workflow

- **手动执行：** Actions → `Serv00 Auto Login (每月1号)` → `Run workflow`
- **自动执行：** 每月 1 号 UTC 0:00（北京时间早上 8:00）自动运行

### 4. 查看结果

执行完成后可在 Actions 页面查看日志，截图会上传到 Artifacts 中。

## 注意事项

- 账号密码不要写在代码里，务必使用 GitHub Secrets。
- 如果遇到 Cloudflare/Turnstile 人机验证，脚本会跳过并记录。
- 如需修改执行频率，编辑 `.github/workflows/login.yml` 中的 `cron` 表达式。