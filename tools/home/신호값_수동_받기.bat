@echo off
rem Signal value manual fetch (not automatic). Usage: 신호값_수동_받기.bat 4034 4039
rem Steps: fetch (receive and reduce) then build (write data\sigdir-seoul.json). No commit, no push.
if "%~1"=="" goto usage
cd /d "%~dp0..\.."
echo [1/2] receive: %*
py -3.12 -X utf8 -u tools\signal\spat-bake.py fetch %*
if errorlevel 1 goto fail
echo [2/2] build: data\sigdir-seoul.json
py -3.12 -X utf8 -u tools\signal\spat-bake.py build
if errorlevel 1 goto fail
echo Done. data\sigdir-seoul.json updated. Nothing committed or pushed.
pause
exit /b 0
:usage
echo usage: 신호값_수동_받기.bat 교차로번호 [교차로번호 ...]
echo example: 신호값_수동_받기.bat 4034 4039
pause
exit /b 1
:fail
echo stopped. check the messages above.
pause
exit /b 1