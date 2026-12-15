@echo off
title Upload OgaDriver to VPS
color 0A
cls
echo ======================================================================
echo             OGADRIVER - VPS AUTOMATIC UPLOADER
echo ======================================================================
echo.
if "%OGADRIVER_VPS_HOST%"=="" (
    echo [ERROR] Set OGADRIVER_VPS_HOST environment variable before running.
    exit /b 1
)
echo Target Server: %OGADRIVER_VPS_HOST%
echo Source File:   C:\xampp\htdocs\ogadriver.ng\ogadriver_deploy.zip
echo Destination:   /var/www/ogadriver_deploy.zip
echo.
echo ======================================================================
echo [INFO] When prompted below, type your VPS password and press Enter.
echo        (Note: the password letters will be hidden as you type)
echo ======================================================================
echo.

cd /d C:\xampp\htdocs\ogadriver.ng
scp .\ogadriver_deploy.zip root@%OGADRIVER_VPS_HOST%:/var/www/

echo.
if %errorlevel% equ 0 (
    color 02
    echo ======================================================================
    echo [SUCCESS] Upload completed successfully!
    echo The file ogadriver_deploy.zip is now inside /var/www/ on your VPS.
    echo ======================================================================
) else (
    color 0C
    echo ======================================================================
    echo [ERROR] Upload was not completed.
    echo Please verify your root password and try again.
    echo ======================================================================
)
echo.
pause
