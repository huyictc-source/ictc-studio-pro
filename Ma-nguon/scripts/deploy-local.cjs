const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process')
const root=path.resolve(__dirname,'..'),target=path.resolve('D:/Du_an/Chinh sua-chinhmau')
if(target!=='D:\\Du_an\\Chinh sua-chinhmau')throw Error('Sai thư mục bàn giao.')
fs.mkdirSync(target,{recursive:true})
const source=path.join(target,'Ma-nguon'),app=path.join(target,'Chuong-trinh'),docs=path.join(target,'Tai-lieu')
for(const folder of [source,app,docs])if(fs.existsSync(folder)&&fs.readdirSync(folder).length)throw Error('Thư mục đã có dữ liệu: '+folder)
const skip=new Set(['node_modules','.git','.claude','.github','release','native-export-test.jpg','package-lock.json','tsconfig.tsbuildinfo','__screenshots__'])
fs.cpSync(root,source,{recursive:true,filter:p=>!skip.has(path.basename(p))})
fs.cpSync(path.join(root,'release','Chuong-trinh'),app,{recursive:true})
fs.mkdirSync(docs,{recursive:true})
for(const name of ['HUONG-DAN.md','RA-SOAT-MA-NGUON.md','THIRD-PARTY-NOTICES.md'])fs.copyFileSync(path.join(root,name),path.join(docs,name))
const git='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1215-218-0_26.1215.218.0_x64__3k8sg7r9htsxt/dependencies/native/git/cmd/git.exe'
const commit=cp.execFileSync(git,['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim()
fs.writeFileSync(path.join(source,'UPSTREAM-COMMIT.txt'),`https://github.com/brianmojena/iris\n${commit}\n`)
const result={application:'SAC Studio',version:'1.0.0',platform:'Windows x64',date:'2026-12-16',upstream:{project:'Iris',commit},checks:{typescript:'passed',productionBuild:'passed',browserTests:{passed:95,failed:0,files:9,browser:'Microsoft Edge'},manual:['Mở JPEG trong bản Windows độc lập','Chọn bộ màu trong giao diện','Xuất PNG 1280x822','Đồng bộ hai ảnh và xuất ZIP; kiểm tra CRC','Lưu công thức màu','Thêm vùng chỉnh sửa','Xuất JPEG 1280x822 từ Windows qua hộp thoại lưu tệp']},limitations:['Chưa giải mã RAW','Chưa có AI nâng độ phân giải hoặc sửa da','Xuất 8-bit; giới hạn kích thước GPU','Bộ màu mô phỏng độc lập, không phải profile hãng','EXE chưa ký số']}
fs.writeFileSync(path.join(docs,'KET-QUA-KIEM-THU.json'),JSON.stringify(result,null,2))
fs.writeFileSync(path.join(target,'BAT-DAU.txt'),'SẮC STUDIO — WINDOWS 1.0\r\n\r\nMở: Chuong-trinh\\SAC-Studio.exe\r\nGiữ nguyên toàn bộ thư mục đi kèm EXE. Không cần mạng, Node.js hoặc tài khoản để chỉnh ảnh.\r\n\r\nMã nguồn: Ma-nguon\\\r\nHướng dẫn: Tai-lieu\\HUONG-DAN.md\r\nRà soát nguồn: Tai-lieu\\RA-SOAT-MA-NGUON.md\r\nKiểm thử: Tai-lieu\\KET-QUA-KIEM-THU.json\r\n\r\nBản 1.0 có 18 lựa chọn màu, HSL, đường cong, bánh xe màu, chỉnh theo vùng, LUT .cube, giảm nhiễu truyền thống, lưu công thức, thư viện phiên và xuất ZIP. Chưa có RAW hoặc AI nâng ảnh.\r\n')
const lines=[]
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())walk(p);else{const hash=crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');lines.push(`${hash}  ${path.relative(target,p)}`)}}}
walk(app);walk(source);walk(docs)
fs.writeFileSync(path.join(target,'SHA256SUMS.txt'),lines.join('\r\n')+'\r\n')
console.log(JSON.stringify({target,exe:path.join(app,'SAC-Studio.exe'),source,files:lines.length,upstream:commit},null,2))
