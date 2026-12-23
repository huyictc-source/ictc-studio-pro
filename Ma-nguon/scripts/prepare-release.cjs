const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const p=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'))
p.name='sac-studio';p.version='1.0.0';p.description='SAC Studio - Vietnamese local photo colour editor';p.main='electron/main.cjs';p.license='MIT';p.scripts.desktop='electron .';p.scripts['package:windows']='node scripts/package-windows.cjs'
fs.writeFileSync(path.join(root,'package.json'),JSON.stringify(p,null,2)+'\n')
if(!fs.existsSync(path.join(root,'UPSTREAM-README.md')))fs.copyFileSync(path.join(root,'README.md'),path.join(root,'UPSTREAM-README.md'))
fs.writeFileSync(path.join(root,'README.md'),'# SẮC Studio\n\nỨng dụng chỉnh màu ảnh tại máy cho Windows.\n\nXem [Hướng dẫn sử dụng](HUONG-DAN.md), [Rà soát mã nguồn](RA-SOAT-MA-NGUON.md), [Nguồn và giấy phép](THIRD-PARTY-NOTICES.md).\n\nPhát triển từ [Iris](https://github.com/brianmojena/iris) của Brian Mojena, MIT.\n')
fs.appendFileSync(path.join(root,'.gitignore'),'\nrelease/\nvendor/\nthird-party-licenses/\n')
